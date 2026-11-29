import express from "express";
import { userErrorBody } from './src/server/userErrors';
import { createHash } from 'node:crypto';
import path from "path";
import fs from "fs";
import crypto from "crypto";
import dotenv from 'dotenv';
import helmet from "helmet";
import { globalRateLimiter } from "./src/server/rateLimiter.ts";
import { authenticate } from "./src/server/middleware/authMiddleware.ts";
import { registerPrintRelay } from "./src/server/printRelay.ts";
import { initServerLogger, captureServerException, logger } from "./src/server/logger.ts";
import { isValidMeasurementUnit } from "./src/utils/measurementUnits.ts";
import { validateMeasurementsPayload } from "./src/server/validateMeasurementsPayload.ts";
import { asyncHandler, clientIp, internalError } from './src/server/http';
import { checkTrackingRateLimit, checkPhoneLookupRateLimit } from './src/server/rateLimits';
import { registerHealthRoutes } from "./src/server/routes/health.ts";
import { registerCronRoutes } from "./src/server/routes/cron.ts";
import { registerSuperAdminOrderImagesRoutes, registerSentryTestRoutes } from "./src/server/routes/superAdmin.ts";
import { registerAdminRoutes, registerBlogPublishNowRoutes } from "./src/server/routes/admin.ts";
import { registerSaasTempPasswordRoutes, registerSaasResetPasswordRoutes } from "./src/server/routes/saas.ts";
import { registerTenantRoutes } from "./src/server/routes/tenant.ts";
import { registerInventoryAdjustmentRoutes } from "./src/server/routes/inventoryAdjustments.ts";
import { registerAssistantHistoryRoutes, registerAssistantSettingsRoutes, registerAssistantChatRoutes } from "./src/server/routes/assistant.ts";
import { registerZatcaRoutes } from "./src/server/routes/zatca.ts";
import { registerStaffPushSubscribeRoutes, registerStaffCreateRoutes, registerStaffPinRoutes } from "./src/server/routes/staff.ts";

// { path: [...] }, not bare dotenv.config() -- this repo has no .env file,
// only .env.local (written by `vercel env pull`); bare dotenv.config() only
// looks for .env and silently loads nothing (verified directly). This
// call's own position here is actually moot for the imports above (ES
// module imports evaluate first -- see src/server/rateLimiter.ts's
// comment), which is exactly why rateLimiter.ts/firebase-admin.ts/
// supabase-admin.ts each also call this themselves; kept here too for
// anything in this file itself that reads process.env at module scope.
dotenv.config({ path: ['.env.local', '.env'] });
initServerLogger();

const app = express();

// بلا هذا، Express لا يثق بترويسة X-Forwarded-For إطلاقاً و req.ip يرجع
// عنوان وكيل Vercel الداخلي نفسه لكل الطلبات -- فكل تحديد معدّل مبني على IP
// (المحدّد العام أدناه، /api/staff/verify-pin، printRelay.ts، ونقطة تتبّع
// الطلب العامة) كان إما يُطبَّق على "IP" واحد وهمي مشترك بين كل المستخدمين،
// أو -- إن اعتُمِد على الترويسة مباشرة بلا `trust proxy` -- قابلاً للتزييف
// الكامل من طالب الخدمة نفسه (Express يتجاهل الترويسة المزوَّرة فقط عندما
// لا يثق بها؛ قراءتها يدوياً كما في clientIp() أدناه لا تحلّ هذا). Vercel
// يمرّ عبر قفزة وكيل واحدة موثوقة قبل الوصول لدالة السيرفر.
app.set('trust proxy', 1);

// seen-structured-logging-task.md: every request gets a child pino logger
// carrying a correlation id, attached to req.log so every handler below can
// log structured JSON instead of console.*. Reuses Vercel's own x-vercel-id
// when present (ties our log lines to Vercel's own request trace) instead
// of inventing a second id; falls back to a fresh UUID for local dev where
// that header doesn't exist. tenant_id/staff_id get added by authenticate()
// itself once it resolves req.user, not here -- this runs before auth.
app.use((req: any, res, next) => {
  const requestId = (req.headers['x-vercel-id'] as string) || crypto.randomUUID();
  req.log = logger.child({ requestId });
  next();
});

// E-2 (security-fix-tasklist.md) / seen-master-backlog-and-structure.md P4:
// CSP allowlist below is the result of a full repo survey of every external
// origin the client actually loads scripts/styles/fonts/images from, or
// connects to (fetch/XHR/WebSocket) -- Google Identity Services (login),
// Firebase Auth + FCM (still used for auth/push, not Firestore/Storage),
// Supabase (REST + Realtime WebSocket + Storage), Google Fonts, OpenStreetMap
// (address picker in onboarding), and api.ipify.org. Moyasar (payments) is
// server-side only today (paymentService.ts calls it directly from Node,
// never from the browser) so it deliberately has no browser CSP entry yet --
// add one if a client-side Moyasar widget is ever introduced.
//
// script-src has no 'unsafe-inline': confirmed both index.html and the built
// dist/index.html only ever load external <script src="..."> tags, never an
// inline block. style-src keeps 'unsafe-inline' -- auditing every React
// inline style={} usage across the whole app to remove it isn't proportional
// here, and inline *style* injection is a far lower-severity CSP gap than
// inline *script* injection (which this policy does fully close).
//
// VITE_SUPABASE_URL/VITE_FIREBASE_AUTH_DOMAIN are read from the same .env
// dotenv already loads above -- Vite only *filters* which VITE_-prefixed
// vars reach the browser bundle, it doesn't hide them from plain Node
// process.env, so the server can derive the exact project host instead of
// hardcoding it.
// The origins as they are (https/wss in production; http/ws for the local
// database the golden-path tests run against -- seen-stability-guardrails-task.md).
const supabaseOrigin = (() => {
  try { return new URL(process.env.VITE_SUPABASE_URL || '').origin; } catch { return ''; }
})();
const supabaseSocketOrigin = supabaseOrigin.replace(/^http/, 'ws');
const firebaseAuthDomain = process.env.VITE_FIREBASE_AUTH_DOMAIN || '';

// crossOriginOpenerPolicy is explicitly relaxed to same-origin-allow-popups
// (Google's own recommendation for Identity Services): helmet's default
// same-origin COOP isolates the Google Sign-In popup from window.opener,
// breaking the postMessage-based credential handoff Login.tsx relies on.
//
// IMPORTANT -- this CSP is duplicated in vercel.json's own `headers` block.
// vercel.json's rewrites send every non-/api/* request straight to the
// static index.html, bypassing this Express app (and this helmet
// middleware) entirely -- so THAT copy, not this one, is what actually
// reaches the browser for real page loads in production/staging on Vercel.
// This one only governs /api/* responses and local `npm run dev`. Found
// live (2026-09-27): a style-src fix landed here but not in vercel.json,
// so production kept serving the old header. Any CSP change here must be
// mirrored in vercel.json's headers[0].headers, or it never ships.
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://accounts.google.com', 'https://www.gstatic.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: [
        "'self'", 'data:', 'blob:',
        ...(supabaseOrigin ? [supabaseOrigin] : []),
        'https://*.tile.openstreetmap.org',
        'https://firebasestorage.googleapis.com',
      ],
      connectSrc: [
        "'self'",
        ...(supabaseOrigin ? [supabaseOrigin, supabaseSocketOrigin] : []),
        'https://accounts.google.com',
        'https://oauth2.googleapis.com',
        'https://identitytoolkit.googleapis.com',
        'https://securetoken.googleapis.com',
        'https://fcmregistrations.googleapis.com',
        'https://fcm.googleapis.com',
        'https://firebaseinstallations.googleapis.com',
        'https://api.ipify.org',
        'https://nominatim.openstreetmap.org',
        // Sentry stays a no-op until VITE_SENTRY_DSN is set (src/lib/logger.ts)
        // -- pre-allowing its ingest hosts now means turning monitoring on
        // later needs no CSP follow-up.
        'https://*.ingest.sentry.io',
        'https://*.ingest.us.sentry.io',
        'https://*.ingest.de.sentry.io',
      ],
      frameSrc: [
        "'self'",
        'https://accounts.google.com',
        ...(firebaseAuthDomain ? [`https://${firebaseAuthDomain}`] : []),
      ],
      workerSrc: ["'self'", 'https://www.gstatic.com'],
      manifestSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
    },
  },
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  // Same reasoning as COOP above: helmet's default require-corp COEP has its
  // own known conflicts with Google Identity Services' cross-origin iframe/
  // script -- left disabled since nothing here asked for it and getting it
  // wrong risks the exact same login breakage this whole CSP pass is trying
  // to avoid.
  crossOriginEmbedderPolicy: false,
}));
// seen-ux-fixes-batch-task.md #3: /api/health had no exception -- a branch
// with several cashier devices sharing one IP could exceed 120 req/min
// across ALL of them combined, and the connectivity check itself (the one
// request that must never be rate-limited, or the app wrongly reports
// "offline" while the internet is actually fine) would get a 429 like any
// other route.
//
// seen-rate-limiting-redis-task.md: was express-rate-limit's in-memory
// MemoryStore -- ineffective on Vercel serverless, each function instance
// keeps its own counter. Now backed by Upstash Redis (fail-open on Upstash
// errors, see src/server/rateLimiter.ts).
app.use(globalRateLimiter((req) => req.path === '/api/health' || req.path === '/api/ping'));

// حجم كبير لأن بيانات الرسم النقطي للفاتورة قد تصل لعدة ميغابايت
app.use(express.json({ limit: '25mb' }));

// CORS لمسارات /api/public/* فقط (seen-companion-app-android-task.md, Track B).
// تطبيق العميل الأصلي يعمل من أصل https://localhost (خادم Capacitor
// المحلي)، فأي طلب لهذا الأصل الحقيقي (staging.seentech.io) يُعتبر
// cross-origin -- اكتُشف هذا فعلياً عبر اختبار حي على جهاز حقيقي (كل طلبات
// /api/public/order-lookup كانت تُحجَب بصمت من WebView قبل هذا الإصلاح).
// آمن لأن هذه المسارات عامة بالتصميم أصلاً (بلا كوكيز، بلا جلسة) --
// الحماية الفعلية هي رمز التتبّع/رقم الفاتورة+الجوال وتحديد المعدّل، لا
// أصل الطلب. لا يمسّ أي مسار آخر (موظف/مصادَق).
app.use('/api/public', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  // helmet's default Cross-Origin-Resource-Policy: same-origin blocks a
  // cross-origin fetch's response from being read by the page even when
  // CORS headers above allow it -- CORP is enforced independently of CORS.
  // Override it for this same public-by-design surface only.
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

/* ================================================================
   وسيط الطباعة  —  SEEN POS Printing
   ----------------------------------------------------------------
   كل مسارات /api/print/* معرّفة في src/server/printRelay.ts:

     • الوسيط السحابي (relay): جهاز الكاشير يتصل خارجاً وينتظر المهام،
       فتعمل الطباعة الصامتة من أي جهاز — ويندوز أو أندرويد — بدون أي
       اتصال بـ localhost، وبذلك نتجاوز حجب Local Network Access و
       Mixed Content الذي كان يجعل الوسيط يبدو «غير مُشغَّل».

     • الطباعة المباشرة على طابعة شبكة (TCP 9100) عند تشغيل السيرفر
       داخل شبكة المتجر.
   ================================================================ */

registerPrintRelay(app);

// API Routes

// C-1 (security-fix-tasklist.md): this endpoint is intentionally
// unauthenticated (a public invoice link), so it must never return more
// than PublicInvoice.tsx actually renders. The previous version spread the
// full `orders`/`tenants`/`customers` rows into the response, leaking
// customer phone/measurements, tenant owner_email/owner_uid/commercial_register,
// and internal order fields (notes, images, created_by, branch_id) to anyone
// who guessed or was handed an invoice id.
//
// Also fixed a functional bug found while verifying this against the live
// schema: `orders` has no `items` or `store_name`/`vat_amount` columns --
// items live in a separate `order_items` table, the tenant's display name
// column is `name`, and the tax column is `tax_amount`. The old code was
// silently sending `items: undefined` and `storeName: undefined` for every
// public invoice.
app.get("/api/public/invoices/:id", async (req, res) => {
  try {
    const { id } = req.params;

    // Lazy import to ensure supabaseAdmin is initialized
    const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");

    // seen-deep-technical-audit.md Medium tier: this route had no rate limit
    // at all, unlike every other /api/public/* route. Low actual risk --
    // `id` is orders.id, an unguessable UUID, not a short/sequential token
    // -- but added for consistency with the rest. Same shared
    // tracking_attempts limiter the order-tracking routes already use.
    const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
    if (!allowed) {
      return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
    }

    const { data: orderData, error: orderError } = await supabaseAdmin
      .from('orders')
      .select('order_number, order_date, total_amount, tax_amount, tax_rate, tenant_id, customer_id')
      .eq('id', id)
      .maybeSingle();

    if (orderError || !orderData) {
      await recordFailure();
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const [{ data: tenantData }, { data: customerData }, { data: itemsData }, { data: invoiceData }] = await Promise.all([
      supabaseAdmin
        .from('tenants')
        .select('name, vat_number, phone, logo_url, is_tax_enabled')
        .eq('id', orderData.tenant_id)
        .maybeSingle(),
      orderData.customer_id
        ? supabaseAdmin.from('customers').select('name').eq('id', orderData.customer_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabaseAdmin.from('order_items').select('name, quantity, price').eq('order_id', id),
      // P4 (UX-14): the invoice's own QR (Phase 2 once signed), not one rebuilt in the browser.
      supabaseAdmin.from('tax_invoices').select('invoice_number, zatca_qr, qr_payload').eq('order_id', id).maybeSingle(),
    ]);
    const { taxRatePercent } = await import('./src/shared/taxRate.ts');

    res.json({
      order: {
        orderNumber: orderData.order_number,
        orderDate: orderData.order_date,
        totalAmount: orderData.total_amount,
        vatAmount: orderData.tax_amount,
        // P4 (UX-14): the order's own rate, not a printed 15%.
        taxRatePercent: taxRatePercent(orderData.tax_rate) ?? 0,
        items: itemsData || [],
      },
      invoice: invoiceData ? {
        invoiceNumber: invoiceData.invoice_number,
        qr: invoiceData.zatca_qr || invoiceData.qr_payload || null,
      } : null,
      tenant: tenantData ? {
        storeName: tenantData.name,
        vatNumber: tenantData.vat_number,
        phone: tenantData.phone,
        logoUrl: tenantData.logo_url,
        isTaxRegistered: Boolean(tenantData.is_tax_enabled && tenantData.vat_number),
      } : null,
      customer: customerData ? { name: customerData.name } : null,
    });
  } catch (err) {
    logger.error({ err }, "Error fetching invoice");
    res.status(500).json({ error: 'تعذّر تحميل الفاتورة حالياً، حاول بعد قليل أو تواصل مع المتجر' });
  }
});

// صفحة تتبّع الطلب العامة (/track/:token في الواجهة) -- بلا مصادقة، رمز
// عشوائي غير قابل للتخمين (orders.tracking_token). نفس نمط
// /api/public/invoices/:id أعلاه: supabaseAdmin (يتجاوز RLS) مع اختيار
// الحقول المسموحة فقط يدوياً -- لا استعلام عام مباشر من المتصفح على
// orders، ولا RPC معرَّض لـanon (تفادياً للاعتماد على رؤية IP الحقيقي
// للعميل داخل Postgres خلف مجمِّع الاتصالات). التفاصيل الكاملة في
// docs/reports/PUBLIC_TRACKING_SPEC.md.
//
// تحديد معدّل: جدول tracking_attempts (نفس نمط print_pair_attempts في
// printRelay.ts) يعدّ محاولات كل IP، ويُزاد فقط عند عدم إيجاد طلب -- حتى لا
// يُعاقَب عميل شرعي يعيد تحميل صفحة تتبّعه الصحيحة.
const TRACKING_TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// P6: sign-in by phone number. The phone and the password come in together
// and a session goes out; the browser never receives the account's email,
// and a wrong phone and a wrong password get the same answer. Limited per
// IP and per phone number.
app.post("/api/auth/sign-in-with-phone", asyncHandler(async (req, res) => {
  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");
  const phone = String((req.body || {}).phone || '').trim();
  const password = String((req.body || {}).password || '');
  if (!phone || !password) {
    return res.status(400).json({ ok: false, error: 'رقم الجوال وكلمة المرور مطلوبان' });
  }

  const byIp = await checkPhoneLookupRateLimit(supabaseAdmin, clientIp(req));
  const byPhone = await checkPhoneLookupRateLimit(supabaseAdmin, `phone:${phone}`);
  if (!byIp.allowed || !byPhone.allowed) {
    return res.status(429).json({ ok: false, error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
  }
  await byIp.recordAttempt();
  await byPhone.recordAttempt();

  const { data: reqRow } = await supabaseAdmin.from('tailor_requests').select('email').eq('phone', phone).maybeSingle();
  let email: string | null = reqRow?.email || null;
  if (!email) {
    const { data: staffRow } = await supabaseAdmin.from('staff').select('email').eq('phone', phone).maybeSingle();
    email = staffRow?.email || null;
  }
  const refused = () => res.status(401).json({ ok: false, error: 'رقم الجوال أو كلمة المرور غير صحيحة' });
  if (!email) return refused();

  // A client of its own for this one sign-in: the shared supabaseAdmin must
  // never pick up a user's session.
  const { createClient } = await import('@supabase/supabase-js');
  const signer = createClient(
    (process.env.VITE_SUPABASE_URL || '').trim(),
    (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
  const { data, error } = await signer.auth.signInWithPassword({ email, password });
  if (error || !data?.session) return refused();
  res.json({ ok: true, session: { access_token: data.session.access_token, refresh_token: data.session.refresh_token } });
}));

// Retired route: older installed apps get a clear answer.
app.post("/api/auth/lookup-email-by-phone", (_req, res) => {
  res.status(410).json({ ok: false, error: 'حدّث التطبيق ثم سجّل الدخول من جديد' });
});

app.get("/api/public/order-tracking/:token", asyncHandler(async (req, res) => {
  const { token } = req.params;
  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");

  // شكل غير صالح أصلاً (لا حتى UUID) -- لا داعي لاستهلاك حصة تحديد المعدّل
  // أو الوصول لقاعدة البيانات على تخمينات عشوائية واضحة.
  if (!TRACKING_TOKEN_RE.test(token)) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
  if (!allowed) {
    return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
  }

  // Embedded select (one round trip) instead of orders then tenants
  // sequentially -- this is an unauthenticated, WhatsApp-shared page whose
  // whole point is a fast first load.
  const { data: orderData } = await supabaseAdmin
    .from('orders')
    .select('order_number, status, status_key, delivery_date, total_amount, paid_amount, remaining_amount, tenant:tenants(name, logo_url, vertical, phone, address, city)')
    .eq('tracking_token', token)
    .maybeSingle();

  if (!orderData) {
    await recordFailure();
    return res.status(404).json({ error: 'Order not found' });
  }

  const tenantData = (orderData as any).tenant;

  res.json({
    order_number: orderData.order_number,
    status: (orderData as any).status_key || orderData.status,
    shop_name: tenantData?.name || '',
    shop_logo_url: tenantData?.logo_url || null,
    delivery_date: orderData.delivery_date,
    // seen-merchant-trial-test-2026-11-26.md: what is left to pay, and how to reach the shop.
    ...(await import("./src/server/publicTrackingExtras.ts")).publicTrackingExtras(orderData as any, tenantData),
    ...(await publicTrackingStages(supabaseAdmin, tenantData?.vertical, (orderData as any).status_key)),
  });
}));

// بديل يدوي عن كتابة tracking_token (رمز UUID طويل، غير عملي لإعادة كتابته
// يدوياً) لتطبيق "طلباتي" في تطبيق العميل -- seen-companion-app-android-task.md
// Track B. يعيد الآلية الأمنية نفسها بشكل مختلف: بدل token عشوائي واحد،
// يتطلّب معرفة رقمي الطلب معاً (order_number + آخر 4 أرقام من جوال
// العميل المسجَّل على الطلب) -- بها فقط، بلا مصادقة، تماماً كأنظمة تتبّع
// الشحن التجارية (رقم الشحنة + الرمز البريدي). عمداً لا يقبل order_number
// وحده: هذا رقم صغير قابل للتخمين/التسلسل، وربطه بآخر 4 أرقام من الجوال
// (10,000 احتمال) يرفع تكلفة التخمين العشوائي بشكل كافٍ خلف نفس تحديد
// المعدّل بالأسفل. يعيد tracking_token نفسه عند النجاح فقط -- هذا الاستثناء
// الوحيد المتعمَّد لإرجاع التوكِن من السيرفر، لأن الطالب أثبت للتو معرفته
// بسرّين معاً لا سرّاً واحداً مخمَّناً.
// seen-verticals-readiness-task.md Phase 2: a shop on a vertical other than
// men's tailoring has its own stages (a sofa goes through «تنجيد», not
// «خياطة»). The tracking page builds its steps from them; for men's
// tailoring nothing is added and the page keeps its fixed steps.
async function publicTrackingStages(supabaseAdmin: any, vertical: string | null | undefined, statusKey: string | null | undefined) {
  if (!vertical || vertical === 'mens_tailoring') return {};
  const { data } = await supabaseAdmin
    .from('vertical_workflow_stages')
    .select('stage_key, label_ar, label_en, label_ur, phase, sort')
    .eq('vertical_key', vertical)
    .order('sort');
  const stages = (data || []) as Array<{ stage_key: string; label_ar: string; label_en?: string | null; label_ur?: string | null; phase?: string | null }>;
  if (stages.length === 0 || stages.some((st) => !st.phase)) return {};
  const current = stages.find((st) => st.stage_key === statusKey);
  return {
    phase: current?.phase ?? null,
    stages: stages
      .filter((st) => st.phase !== 'cancelled')
      .map((st) => ({ key: st.stage_key, phase: st.phase, label_ar: st.label_ar, label_en: st.label_en ?? null, label_ur: st.label_ur ?? null })),
  };
}

const ORDER_LOOKUP_NUMBER_RE = /^[0-9]{1,10}$/;
const PHONE_LAST4_RE = /^[0-9]{4}$/;
const ORDER_LOOKUP_FAILURES_PER_HOUR = 10;

app.post("/api/public/order-lookup", asyncHandler(async (req, res) => {
  const orderNumberRaw = (req.body || {}).orderNumber;
  const phoneLast4 = (req.body || {}).phoneLast4;
  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");

  const orderNumber = typeof orderNumberRaw === 'string' || typeof orderNumberRaw === 'number'
    ? String(orderNumberRaw).trim()
    : '';

  if (!ORDER_LOOKUP_NUMBER_RE.test(orderNumber) || typeof phoneLast4 !== 'string' || !PHONE_LAST4_RE.test(phoneLast4)) {
    return res.status(400).json({ error: 'Invalid input' });
  }

  const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
  if (!allowed) {
    return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
  }
  // P6: also limited per order number, 10 failures an hour
  // (increment_order_lookup_failure, 20270107000001).
  const { data: numberRec } = await supabaseAdmin.from('tracking_attempts').select('count, reset_at').eq('ip', `order:${orderNumber}`).maybeSingle();
  if (numberRec && new Date(numberRec.reset_at).getTime() > Date.now() && numberRec.count >= ORDER_LOOKUP_FAILURES_PER_HOUR) {
    return res.status(429).json({ error: 'محاولات كثيرة جداً لهذا الطلب. حاول بعد ساعة، أو استخدم رابط التتبع من رسالة المحل.' });
  }

  const { data: candidates } = await supabaseAdmin
    .from('orders')
    .select('order_number, status, status_key, delivery_date, tracking_token, tenant:tenants(name, logo_url, vertical), customer:customers(phone)')
    .eq('order_number', Number(orderNumber));

  // order_number مُتسلسِل لكل مستأجر على حدة، لا فريد على مستوى المنصّة
  // كلها -- والاستعلام أعلاه بلا أي تقييد بمستأجر (لا يوجد سياق مستأجر
  // معروف في تطبيق العميل أصلاً). تصادم نادر لكن حقيقي: مستأجران مختلفان
  // كلاهما لديه order_number مطابق، وصدفةً عميلان مختلفان لكل منهما جوال
  // ينتهي بنفس 4 أرقام -- match() القديمة كانت تأخذ أول نتيجة تصادف
  // مطابقتها فتُسرِّب بيانات طلب مستأجر آخر للعميل الخطأ. أكثر من نتيجة
  // مطابقة = حالة ملتبسة تُرفَض بدل تخمين الأقرب.
  const matches = (candidates || []).filter((o: any) => (o.customer?.phone || '').endsWith(phoneLast4));

  if (matches.length !== 1) {
    await recordFailure();
    await supabaseAdmin.rpc('increment_order_lookup_failure', { p_order_number: orderNumber });
    return res.status(404).json({ error: 'Order not found' });
  }
  const orderData = matches[0];

  const tenantData = (orderData as any).tenant;

  res.json({
    tracking_token: orderData.tracking_token,
    order_number: orderData.order_number,
    status: (orderData as any).status_key || orderData.status,
    shop_name: tenantData?.name || '',
    shop_logo_url: tenantData?.logo_url || null,
    delivery_date: orderData.delivery_date,
    ...(await publicTrackingStages(supabaseAdmin, tenantData?.vertical, (orderData as any).status_key)),
  });
}));

// تفعيل إشعارات Push من صفحة التتبّع العامة نفسها -- بلا حساب، الاشتراك
// مربوط بـ tracking_token فقط (انظر 20260904000000_order_push_subscriptions.sql).
// seen-open-verticals-task.md, shared item 3: the customer's quote link --
// view it, approve an option, ask for a change, or decline. Rate-limited per
// IP like order tracking; the logic is src/server/publicQuotes.ts.
app.get("/api/public/quote/:token", asyncHandler(async (req, res) => {
  const { token } = req.params;
  if (!TRACKING_TOKEN_RE.test(token)) return res.status(404).json({ error: 'Quote not found' });
  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");
  const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
  if (!allowed) return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
  const { viewPublicQuote } = await import("./src/server/publicQuotes.ts");
  const reply = await viewPublicQuote((fn, args) => supabaseAdmin.rpc(fn, args) as any, token);
  if (reply.status === 404) await recordFailure();
  res.status(reply.status).json(reply.body);
}));

app.post("/api/public/quote/:token/respond", asyncHandler(async (req, res) => {
  const { token } = req.params;
  if (!TRACKING_TOKEN_RE.test(token)) return res.status(404).json({ error: 'Quote not found' });
  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");
  const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
  if (!allowed) return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
  const { respondPublicQuote } = await import("./src/server/publicQuotes.ts");
  const reply = await respondPublicQuote((fn, args) => supabaseAdmin.rpc(fn, args) as any, token, req.body);
  if (reply.status === 404) await recordFailure();
  res.status(reply.status).json(reply.body);
}));

// seen-open-verticals-task.md, wave 3 (item 5): the design approval link --
// the design photos (signed links) and the customer's answer. Rate-limited
// like order tracking; the logic is src/server/publicDesign.ts.
app.get("/api/public/design/:token", asyncHandler(async (req, res) => {
  const { token } = req.params;
  if (!TRACKING_TOKEN_RE.test(token)) return res.status(404).json({ error: 'Design not found' });
  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");
  const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
  if (!allowed) return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
  const { viewPublicDesign } = await import("./src/server/publicDesign.ts");
  const reply = await viewPublicDesign((fn, args) => supabaseAdmin.rpc(fn, args) as any, async (paths) => {
    const { data } = await supabaseAdmin.storage.from('order-images').createSignedUrls(paths, 3600);
    return Object.fromEntries((data || []).filter((d: any) => d.signedUrl).map((d: any) => [d.path, d.signedUrl]));
  }, token);
  if (reply.status === 404) await recordFailure();
  res.status(reply.status).json(reply.body);
}));

app.post("/api/public/design/:token/respond", asyncHandler(async (req, res) => {
  const { token } = req.params;
  if (!TRACKING_TOKEN_RE.test(token)) return res.status(404).json({ error: 'Design not found' });
  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");
  const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
  if (!allowed) return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
  const { respondPublicDesign } = await import("./src/server/publicDesign.ts");
  const reply = await respondPublicDesign((fn, args) => supabaseAdmin.rpc(fn, args) as any, token, req.body);
  if (reply.status === 404) await recordFailure();
  res.status(reply.status).json(reply.body);
}));

app.post("/api/public/order-tracking/:token/subscribe", asyncHandler(async (req, res) => {
  const { token } = req.params;
  const fcmToken = (req.body || {}).fcmToken;
  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");

  if (!TRACKING_TOKEN_RE.test(token)) {
    return res.status(404).json({ error: 'Order not found' });
  }
  if (typeof fcmToken !== 'string' || !fcmToken || fcmToken.length > 4096) {
    return res.status(400).json({ error: 'Invalid subscription token' });
  }

  const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
  if (!allowed) {
    return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
  }

  const { data: orderData } = await supabaseAdmin.from('orders').select('id').eq('tracking_token', token).maybeSingle();
  if (!orderData) {
    await recordFailure();
    return res.status(404).json({ error: 'Order not found' });
  }

  // S-32 (audit 2026-11-22): a handful of devices per order, not an
  // unlimited fan-out -- each status change sends one notification per row.
  const MAX_DEVICES_PER_ORDER = 5;
  const { data: subs } = await supabaseAdmin.from('order_push_subscriptions')
    .select('fcm_token').eq('tracking_token', token).limit(MAX_DEVICES_PER_ORDER + 1);
  const alreadySubscribed = (subs || []).some((row: any) => row.fcm_token === fcmToken);
  if (!alreadySubscribed && (subs || []).length >= MAX_DEVICES_PER_ORDER) {
    return res.status(429).json({ error: 'تم الاشتراك في تحديثات هذا الطلب من أجهزة كثيرة' });
  }

  const { error } = await supabaseAdmin.from('order_push_subscriptions').upsert(
    { tracking_token: token, fcm_token: fcmToken, updated_at: new Date().toISOString() },
    { onConflict: 'tracking_token,fcm_token' }
  );
  if (error) {
    logger.error({ err: error }, '[order-tracking/subscribe]');
    return res.status(500).json({ error: 'تعذّر تفعيل إشعارات تتبّع الطلب حالياً، حاول مرة أخرى لاحقاً' });
  }

  res.json({ ok: true });
}));

// فورم مقاسات عام للعميل (/measurements/:token في الواجهة) -- بلا مصادقة،
// نفس نمط /api/public/order-tracking/* أعلاه تماماً: رمز عشوائي غير قابل
// للتخمين (customers.measurements_token)، supabaseAdmin مع اختيار حقول
// صريح، ونفس محدِّد المعدّل المشترك. التفاصيل الكاملة في
// docs/superpowers/specs/2026-11-08-customer-measurements-public-form-design.md.
// S-33 (audit 2026-11-22): the customers row keeps a digest of the link,
// not the link -- the same digest as public.measurements_token_digest().
function measurementsTokenDigest(token: string): string {
  const hex = createHash('sha256').update(token.toLowerCase()).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

app.get("/api/public/measurements/:token", asyncHandler(async (req, res) => {
  const { token } = req.params;
  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");

  if (!TRACKING_TOKEN_RE.test(token)) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
  if (!allowed) {
    return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
  }

  const { data: customerData } = await supabaseAdmin
    .from('customers')
    .select('name, measurements, measurements_token_expires_at, tenant:tenants(name, logo_url, measurement_unit, vertical, status, trashed_at, subscription_status, subscription_end_date, trial_ends_at)')
    .eq('measurements_token', measurementsTokenDigest(token))
    .maybeSingle();

  if (!customerData) {
    await recordFailure();
    return res.status(404).json({ error: 'Customer not found' });
  }
  // seen-readiness-fixes-task.md P4 (OPERATIONS-16 / SECURITY-10): a link lasts
  // 7 days; the shop sends a new one after that.
  const expiresAt = (customerData as any).measurements_token_expires_at;
  if (!expiresAt || new Date(expiresAt).getTime() <= Date.now()) {
    return res.status(410).json({ error: 'Link expired' });
  }

  const tenantData = (customerData as any).tenant;
  // P6 (PLATFORM-17): a link into a shop that is deactivated, in the trash or
  // locked no longer opens -- the same rule the signed-in routes follow.
  const { tenantAccessBlock } = await import('./src/server/tenantAccess.ts');
  if (tenantAccessBlock(tenantData)) {
    return res.status(410).json({ error: 'Link unavailable' });
  }

  // The shop's measurement set, from its vertical (seen-open-verticals-task.md, wave 1).
  const { data: verticalRow } = await supabaseAdmin.from('verticals').select('capabilities').eq('key', tenantData?.vertical || 'mens_tailoring').maybeSingle();
  const measurementSet = (verticalRow?.capabilities as { body_measurements?: string | null } | null)?.body_measurements ?? 'thobe';

  res.json({
    customer_name: customerData.name,
    shop_name: tenantData?.name || '',
    measurement_set: measurementSet,
    shop_logo_url: tenantData?.logo_url || null,
    measurement_unit: isValidMeasurementUnit(tenantData?.measurement_unit) ? tenantData.measurement_unit : 'inch',
    // The tailor's notes (fieldNotes) are for the staff only: never sent to
    // the customer's link (seen-measurements-basic-advanced-task.md q. 6).
    measurements: publicMeasurementsView(customerData.measurements),
  });
}));

/** A customer's stored measurements as their own link may see them: without the staff notes. */
function publicMeasurementsView(measurements: unknown): Record<string, unknown> {
  if (!measurements || typeof measurements !== 'object' || Array.isArray(measurements)) return {};
  const { fieldNotes: _notes, ...rest } = measurements as Record<string, unknown>;
  return rest;
}

app.post("/api/public/measurements/:token", asyncHandler(async (req, res) => {
  const { token } = req.params;
  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");

  if (!TRACKING_TOKEN_RE.test(token)) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
  if (!allowed) {
    return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
  }

  const result = validateMeasurementsPayload((req.body || {}).measurements);
  if (result.ok === false) {
    return res.status(400).json({ error: result.error });
  }
  // The customer's link never writes notes; the save function keeps the
  // tailor's notes already stored (save_public_measurements).
  delete (result.value as { fieldNotes?: unknown }).fieldNotes;

  const { data: customerData } = await supabaseAdmin
    .from('customers')
    .select('id, tenant:tenants(status, trashed_at, subscription_status, subscription_end_date, trial_ends_at)')
    .eq('measurements_token', measurementsTokenDigest(token))
    .maybeSingle();

  if (!customerData) {
    await recordFailure();
    return res.status(404).json({ error: 'Customer not found' });
  }
  // P6 (PLATFORM-17): nothing is written into a shop that is closed.
  {
    const { tenantAccessBlock } = await import('./src/server/tenantAccess.ts');
    if (tenantAccessBlock((customerData as any).tenant)) {
      return res.status(410).json({ error: 'Link unavailable' });
    }
  }

  // P4 (OPERATIONS-16 / SECURITY-10): refused after expiry; the previous
  // measurements are kept and the shop is told.
  const { data: saved, error: updateError } = await supabaseAdmin
    .rpc('save_public_measurements', { p_token: token, p_measurements: result.value });

  if (updateError) {
    return internalError(res, 'Error saving public measurements', updateError);
  }
  if (!saved) {
    return res.status(410).json({ error: 'Link expired' });
  }

  res.json({ ok: true });
}));

// مشترك بين مسارَي إشعار حالة الطلب وإشعار الموظفين بطلب جديد -- يرسل عبر
// FCM لكل اشتراك، وينظّف توكِنات المُلغاة/المنتهية (تفادياً لتكرار نفس
// منطق التنظيف بالضبط في كل مسار push جديد).
async function sendPushAndPruneDeadTokens(
  adminMessaging: any,
  subs: { fcm_token: string }[],
  notification: { title: string; body: string },
  link: string,
  pruneDeadTokens: (deadTokens: string[]) => PromiseLike<any>
): Promise<number> {
  const results = await Promise.allSettled(
    subs.map((s) => adminMessaging.send({
      token: s.fcm_token,
      notification,
      webpush: { fcmOptions: { link } },
    }))
  );

  const deadTokens = results
    .map((r, i) => ({ r, token: subs[i].fcm_token }))
    .filter(({ r }) => r.status === 'rejected' && (r as any).reason?.code === 'messaging/registration-token-not-registered')
    .map(({ token }) => token);

  if (deadTokens.length) {
    await pruneDeadTokens(deadTokens);
  }

  return results.filter((r) => r.status === 'fulfilled').length;
}

// نص عربي مبسّط لحالات الخياطة الرجالية القديمة (mens_tailoring) فقط --
// نفس فجوة STEPS الموثّقة في docs/reports/PUBLIC_TRACKING_SPEC.md: مستأجرو القطاعات
// الأخرى (status_key حر حسب vertical) يحصلون على نص الحالة الخام بدل تسمية
// عربية مترجمة إلى أن يُعمَّم هذا حسب vertical كل تاجر.
const ORDER_STATUS_LABELS_AR: Record<string, string> = {
  measurements_taken: 'تم أخذ المقاسات', cutting: 'قص', sewing: 'خياطة', embroidery: 'تطريز',
  ironing_packaging: 'كي وتغليف', ready: 'جاهز للاستلام', partial_delivered: 'تسليم جزئي',
  delivered: 'تم التسليم', cancelled: 'ملغى',
};

// يُستدعى من العميل (الموظف المصادَق) فور نجاح أي تحديث لحالة طلب --
// Orders.tsx وDashboardToday.tsx (src/utils/orderNotify.ts). لا يعدّل حالة
// الطلب ولا يتوقف عليه أي منطق آخر؛ فشله لا يجب أن يُبطئ أو يُفشل تحديث
// الحالة نفسه (المُستدعي يستخدم fire-and-forget مع try/catch منفصل).
// Security audit 2026-11-22 V-13: links sent in notifications are built on
// Seen's own address, never on whatever Host header the request carried.
// Our own hosts (seentech.io and its subdomains, local development) are
// kept so staging links point at staging; anything else gets seentech.io.
function publicOrigin(req: any): string {
  const host = String(req.get('host') || '').toLowerCase();
  const ours = host === 'seentech.io' || host.endsWith('.seentech.io') || /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return ours ? `${host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https'}://${host}` : 'https://seentech.io';
}

app.post("/api/orders/:id/notify-status", authenticate, asyncHandler(async (req: any, res) => {
  const tenantId = req.user?.tenantId;
  const { id } = req.params;
  if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });

  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");
  const { data: orderData } = await supabaseAdmin
    .from('orders')
    .select('tenant_id, tracking_token, status, status_key, order_number')
    .eq('id', id)
    .maybeSingle();

  if (!orderData || orderData.tenant_id !== tenantId) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const { data: subs } = await supabaseAdmin
    .from('order_push_subscriptions')
    .select('fcm_token')
    .eq('tracking_token', orderData.tracking_token);

  if (!subs || subs.length === 0) {
    return res.json({ ok: true, sent: 0 });
  }

  const { adminMessaging } = await import("./src/server/firebase-admin.ts");
  if (!adminMessaging) {
    return res.json({ ok: true, sent: 0 });
  }

  const statusKey = orderData.status_key || orderData.status;
  // The stage's own name in the shop's vertical (seen-verticals-readiness-task.md
  // Phase 2) -- a sofa's customer read «الحالة الآن: design_approval». The
  // tailoring dictionary only when the vertical does not name the stage.
  const { data: tenantRow } = await supabaseAdmin.from('tenants').select('vertical').eq('id', tenantId).maybeSingle();
  let stageName: string | null = null;
  // Men's tailoring keeps the dictionary's texts exactly as before.
  if (tenantRow?.vertical && tenantRow.vertical !== 'mens_tailoring' && orderData.status_key) {
    const { data: stage } = await supabaseAdmin
      .from('vertical_workflow_stages')
      .select('label_ar')
      .eq('vertical_key', tenantRow.vertical)
      .eq('stage_key', orderData.status_key)
      .maybeSingle();
    stageName = stage?.label_ar || null;
  }
  const title = `طلبك رقم ${orderData.order_number}`;
  const body = `الحالة الآن: ${stageName || ORDER_STATUS_LABELS_AR[statusKey] || statusKey}`;
  const link = `${publicOrigin(req)}/track/${orderData.tracking_token}`;

  const sent = await sendPushAndPruneDeadTokens(adminMessaging, subs, { title, body }, link, (deadTokens) =>
    supabaseAdmin.from('order_push_subscriptions').delete().eq('tracking_token', orderData.tracking_token).in('fcm_token', deadTokens)
  );

  res.json({ ok: true, sent });
}));

registerStaffPushSubscribeRoutes(app);

// كل أدوار MERCHANT_ROLE_KEYS (src/services/permissionService.ts) تملك
// orders.view افتراضياً -- بما فيها accountant وwarehouse_manager
// وbranch_manager (سقطت من نسخة أولى لهذه القائمة، فكانت النقطة تُفعَّل
// بنجاح من إعدادات الموظف بلا أي خطأ ظاهر، لكن لا تُرسل له push إشعار
// فعلياً أبداً). تقريب متعمَّد لصلاحية orders.view الفعلية بدل حساب الأدوار
// المخصّصة الكاملة (roles_permissions/role overrides) هنا؛ الموظف أصلاً
// اختار التفعيل بنفسه من إعداداته، وهذا الفحص طبقة أمان إضافية لا الوحيدة.
// موثَّق كتبسيط معروف في docs/reports/PUBLIC_TRACKING_SPEC.md.
const ORDERS_VIEW_ROLES = ['super_admin', 'owner', 'admin', 'manager', 'branch_manager', 'accountant', 'warehouse_manager', 'cashier', 'tailor'];

// يُستدعى من العميل فور نجاح إنشاء طلب جديد (Orders.tsx، POS.tsx --
// src/utils/orderNotify.ts) لإشعار الموظفين المشتركين. لا ينشئ الطلب ولا
// يتوقف عليه؛ فشله معزول بنفس نمط notify-status أعلاه.
app.post("/api/orders/:id/notify-new-order", authenticate, asyncHandler(async (req: any, res) => {
  const tenantId = req.user?.tenantId;
  const { id } = req.params;
  if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });

  const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");
  // eligibleStaff only depends on tenantId (already known from the
  // verified JWT via req.user, not from the order row) so it doesn't need
  // to wait on orderData -- fetched in parallel instead of after it.
  const [{ data: orderData }, { data: eligibleStaff }] = await Promise.all([
    supabaseAdmin.from('orders').select('tenant_id, order_number, customer_name, total_amount').eq('id', id).maybeSingle(),
    supabaseAdmin.from('staff').select('id').eq('tenant_id', tenantId).eq('status', 'active').in('role', ORDERS_VIEW_ROLES),
  ]);

  if (!orderData || orderData.tenant_id !== tenantId) {
    return res.status(404).json({ error: 'Order not found' });
  }

  // Exclude whoever created the order -- they already saw it happen (and
  // the client-side toast) and don't need an OS push telling them their
  // own order arrived.
  const targetStaffIds = eligibleStaff
    ? eligibleStaff.map((s: { id: string }) => s.id).filter((sid: string) => sid !== req.user?.staffId)
    : [];

  if (targetStaffIds.length === 0) {
    return res.json({ ok: true, sent: 0 });
  }

  const { data: subs } = await supabaseAdmin
    .from('staff_push_subscriptions')
    .select('fcm_token, staff_id')
    .in('staff_id', targetStaffIds);

  if (!subs || subs.length === 0) {
    return res.json({ ok: true, sent: 0 });
  }

  const { adminMessaging } = await import("./src/server/firebase-admin.ts");
  if (!adminMessaging) {
    return res.json({ ok: true, sent: 0 });
  }

  const title = 'طلب مبيعات جديد';
  const body = `${orderData.customer_name || 'عميل'} — #${orderData.order_number} — ${Number(orderData.total_amount || 0).toFixed(2)} ر.س`;
  const link = `${publicOrigin(req)}/orders?highlight=${id}`;

  const sent = await sendPushAndPruneDeadTokens(adminMessaging, subs, { title, body }, link, (deadTokens) =>
    supabaseAdmin.from('staff_push_subscriptions').delete().in('fcm_token', deadTokens)
  );

  res.json({ ok: true, sent });
}));

registerHealthRoutes(app);

registerInventoryAdjustmentRoutes(app);

registerSaasTempPasswordRoutes(app);

registerStaffCreateRoutes(app);

registerSaasResetPasswordRoutes(app);

registerStaffPinRoutes(app);

registerAdminRoutes(app);

registerTenantRoutes(app);

registerAssistantHistoryRoutes(app);

registerSuperAdminOrderImagesRoutes(app);

registerAssistantSettingsRoutes(app);

registerSentryTestRoutes(app);

registerAssistantChatRoutes(app);

registerZatcaRoutes(app);

registerCronRoutes(app);

registerBlogPublishNowRoutes(app);

// شبكة أمان أخيرة لما يفلت من كل شيء أعلاه (تسجيل فقط، بلا رد على العميل --
// الطلب الأصلي يبقى معلّقًا حتى وقت دالة Vercel). لا تستدعِ process.exit() في
// unhandledRejection/uncaughtException -- هذا التطبيق يعمل كدالة Vercel
// serverless (عبر api/index.js)، وإنهاء العملية غير مجدٍ/ضار في هذا السياق.
process.on('unhandledRejection', (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  logger.error({ err }, '[unhandledRejection]');
  captureServerException(err, { source: 'unhandledRejection' });
});
process.on('uncaughtException', (err) => {
  logger.error({ err }, '[uncaughtException]');
  captureServerException(err, { source: 'uncaughtException' });
});

// middleware معالجة أخطاء عام (4 معاملات) -- يجب أن يُسجَّل بعد كل مسارات
// /api/* أعلاه ليلتقط ما يُمرَّر إليه عبر next(err). لا يغيّر سلوك أي مسار
// يعالج أخطاءه بنفسه (الأغلبية هنا فعلياً يفعل). تنبيه: Express 4 لا يمرّر
// رفض Promise غير ملتقط من معالج async إلى هذا الـ middleware تلقائيًا --
// فقط الأخطاء المتزامنة أو تلك المُمرَّرة يدويًا عبر next(err) (أو معالج
// مُغلَّف بـ asyncHandler أعلاه) تصل إليه. مسار async جديد بلا try/catch
// وبلا asyncHandler سيُترك معلّقًا حتى وقت دالة Vercel، مسجَّلاً فقط عبر
// unhandledRejection أعلاه.
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  ((req as any).log || logger).error({ err }, `[globalErrorHandler] ${req.path}`);
  captureServerException(err, { path: req.path, method: req.method });
  if (res.headersSent) return next(err);
  res.status(500).json(userErrorBody(req, 'server'));
});

async function setupServer() {
  // Public marketing landing page served at the site root "/" for visitors.
  // The SPA (app) keeps handling /login, /dashboard, /orders, ... as usual.
  if (process.env.NODE_ENV !== "production") {
    // Loaded lazily -- this branch never runs under Vercel's serverless
    // Function (see the VERCEL !== '1' guard below), and a static import of
    // the whole Vite dev-server toolchain has no business being pulled into
    // that function's production bundle.
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);

    // Development catch-all route to serve index.html for client-side routing
    app.get('*', async (req, res, next) => {
      // Skip API requests and files with extensions
      if (req.path.startsWith('/api') || req.path.includes('.')) {
        return next();
      }
      try {
        const url = req.originalUrl;
        const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf-8');
        const html = await vite.transformIndexHtml(url, indexHtml);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
}

// Only start the listening server if we're not running as a Vercel function
if (process.env.VERCEL !== '1') {
  setupServer().then(() => {
    const PORT = 3000;
    app.listen(PORT, "0.0.0.0", () => {
      logger.info({ port: PORT }, `Server running on http://localhost:${PORT}`);
    });
  });
}

export default app;
