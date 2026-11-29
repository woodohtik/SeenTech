import express from "express";
import { userErrorBody } from './src/server/userErrors';
import path from "path";
import fs from "fs";
import crypto from "crypto";
import dotenv from 'dotenv';
import helmet from "helmet";
import { globalRateLimiter } from "./src/server/rateLimiter.ts";
import { registerPrintRelay } from "./src/server/printRelay.ts";
import { initServerLogger, captureServerException, logger } from "./src/server/logger.ts";
import { asyncHandler, clientIp } from './src/server/http';
import { checkPhoneLookupRateLimit } from './src/server/rateLimits';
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
import { registerOrderStatusNotifyRoutes, registerOrderNewNotifyRoutes } from "./src/server/routes/orders.ts";
import { registerPublicInvoiceRoutes, registerPublicRoutes } from "./src/server/routes/public.ts";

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

registerPublicInvoiceRoutes(app);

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

registerPublicRoutes(app);

registerOrderStatusNotifyRoutes(app);

registerStaffPushSubscribeRoutes(app);

registerOrderNewNotifyRoutes(app);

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
