import type express from 'express';
import { logger } from "../logger.ts";
import { isValidMeasurementUnit } from "../../utils/measurementUnits.ts";
import { asyncHandler, clientIp, internalError } from '../http';
import { checkTrackingRateLimit } from '../rateLimits';
import { registerPublicBrandingRoute } from './publicBranding.ts';
import { measurementsTokenDigest } from '../measurementsTokenDigest.ts';
import { linkTemplate, linkMeasurementSet, linkStyleOptions, linkHiddenStyleGroups, linkMeasurementsToSave, publicTemplateView, publicMeasurementsView } from '../publicMeasurementTemplate.ts';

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

// فورم مقاسات عام للعميل (/measurements/:token في الواجهة) -- بلا مصادقة،
// نفس نمط /api/public/order-tracking/* أعلاه تماماً: رمز عشوائي غير قابل
// للتخمين (customers.measurements_token)، supabaseAdmin مع اختيار حقول
// صريح، ونفس محدِّد المعدّل المشترك. التفاصيل الكاملة في
// docs/superpowers/specs/2026-11-08-customer-measurements-public-form-design.md.
export function registerPublicInvoiceRoutes(app: express.Express) {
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
      const { supabaseAdmin } = await import("../supabase-admin.ts");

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

      const [{ data: tenantData }, { data: customerData }, { data: itemsData }, { data: invoiceData }, { data: paymentsData }] = await Promise.all([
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
        // seen-full-live-test-2026-12-13-task.md, م1: how it was paid (the way and amount only), for the payment line.
        supabaseAdmin.from('payments').select('method, amount').eq('order_id', id).order('received_at'),
      ]);
      const { taxRatePercent } = await import('../../shared/taxRate.ts');

      res.json({
        order: {
          orderNumber: orderData.order_number,
          orderDate: orderData.order_date,
          totalAmount: orderData.total_amount,
          vatAmount: orderData.tax_amount,
          // P4 (UX-14): the order's own rate, not a printed 15%.
          taxRatePercent: taxRatePercent(orderData.tax_rate) ?? 0,
          items: itemsData || [],
          payments: (paymentsData || []).map((p: { method: string; amount: number }) => ({ method: p.method, amount: Number(p.amount) })),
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
          isTaxEnabled: tenantData.is_tax_enabled !== false, // seen-simplified-invoice-no-trn-task.md: the switch, not the number
        } : null,
        customer: customerData ? { name: customerData.name } : null,
      });
    } catch (err) {
      logger.error({ err }, "Error fetching invoice");
      res.status(500).json({ error: 'تعذّر تحميل الفاتورة حالياً، حاول بعد قليل أو تواصل مع المتجر' });
    }
  });
}

export function registerPublicRoutes(app: express.Express) {
  registerPublicBrandingRoute(app); // GET /api/public/branding: «يعمل بنظام سين» for a visitor, in its own file
  app.get("/api/public/order-tracking/:token", asyncHandler(async (req, res) => {
    const { token } = req.params;
    const { supabaseAdmin } = await import("../supabase-admin.ts");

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
      ...(await import("../publicTrackingExtras.ts")).publicTrackingExtras(orderData as any, tenantData),
      ...(await publicTrackingStages(supabaseAdmin, tenantData?.vertical, (orderData as any).status_key)),
    });
  }));
  app.post("/api/public/order-lookup", asyncHandler(async (req, res) => {
    const orderNumberRaw = (req.body || {}).orderNumber;
    const phoneLast4 = (req.body || {}).phoneLast4;
    const { supabaseAdmin } = await import("../supabase-admin.ts");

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
    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
    if (!allowed) return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
    const { viewPublicQuote } = await import("../publicQuotes.ts");
    const reply = await viewPublicQuote((fn, args) => supabaseAdmin.rpc(fn, args) as any, token);
    if (reply.status === 404) await recordFailure();
    res.status(reply.status).json(reply.body);
  }));
  app.post("/api/public/quote/:token/respond", asyncHandler(async (req, res) => {
    const { token } = req.params;
    if (!TRACKING_TOKEN_RE.test(token)) return res.status(404).json({ error: 'Quote not found' });
    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
    if (!allowed) return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
    const { respondPublicQuote } = await import("../publicQuotes.ts");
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
    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
    if (!allowed) return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
    const { viewPublicDesign } = await import("../publicDesign.ts");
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
    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
    if (!allowed) return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
    const { respondPublicDesign } = await import("../publicDesign.ts");
    const reply = await respondPublicDesign((fn, args) => supabaseAdmin.rpc(fn, args) as any, token, req.body);
    if (reply.status === 404) await recordFailure();
    res.status(reply.status).json(reply.body);
  }));
  app.post("/api/public/order-tracking/:token/subscribe", asyncHandler(async (req, res) => {
    const { token } = req.params;
    const fcmToken = (req.body || {}).fcmToken;
    const { supabaseAdmin } = await import("../supabase-admin.ts");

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
  app.get("/api/public/measurements/:token", asyncHandler(async (req, res) => {
    const { token } = req.params;
    const { supabaseAdmin } = await import("../supabase-admin.ts");

    if (!TRACKING_TOKEN_RE.test(token)) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
    if (!allowed) {
      return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
    }

    const { data: customerData } = await supabaseAdmin
      .from('customers')
      .select('name, tenant_id, measurements, measurements_token_expires_at, tenant:tenants(name, logo_url, measurement_unit, vertical, status, trashed_at, subscription_status, subscription_end_date, trial_ends_at)')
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
    const { tenantAccessBlock } = await import('../tenantAccess.ts');
    if (tenantAccessBlock(tenantData)) {
      return res.status(410).json({ error: 'Link unavailable' });
    }

    // The shop's measurement set, from its vertical (seen-open-verticals-task.md, wave 1),
    // and the measurements its template shows the customer.
    const measurementSet = await linkMeasurementSet(supabaseAdmin, tenantData?.vertical);
    // + the groups the shop hid, not offered here (seen-splash-pickers-style-groups-google-signup-task.md, phase 4).
    const [templateFields, styleOptions, hiddenStyleGroups] = await Promise.all([linkTemplate(supabaseAdmin, (customerData as any).tenant_id, measurementSet), linkStyleOptions(supabaseAdmin, (customerData as any).tenant_id), linkHiddenStyleGroups(supabaseAdmin, (customerData as any).tenant_id)]);

    res.json({
      customer_name: customerData.name,
      shop_name: tenantData?.name || '',
      measurement_set: measurementSet,
      shop_logo_url: tenantData?.logo_url || null,
      measurement_unit: isValidMeasurementUnit(tenantData?.measurement_unit) ? tenantData.measurement_unit : 'inch',
      // The tailor's notes (fieldNotes) are for the staff only: never sent to
      // the customer's link (seen-measurements-basic-advanced-task.md q. 6).
      measurements: publicMeasurementsView(customerData.measurements, templateFields),
      template: publicTemplateView(templateFields), style_options: styleOptions, // + its tailoring options (phase 5)
      hidden_style_groups: hiddenStyleGroups,
    });
  }));
  app.post("/api/public/measurements/:token", asyncHandler(async (req, res) => {
    const { token } = req.params;
    const { supabaseAdmin } = await import("../supabase-admin.ts");

    if (!TRACKING_TOKEN_RE.test(token)) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const { allowed, recordFailure } = await checkTrackingRateLimit(supabaseAdmin, clientIp(req));
    if (!allowed) {
      return res.status(429).json({ error: 'محاولات كثيرة جداً. انتظر دقيقة ثم أعد المحاولة.' });
    }

    const { data: customerData } = await supabaseAdmin
      .from('customers')
      .select('id, tenant_id, measurements, tenant:tenants(vertical, status, trashed_at, subscription_status, subscription_end_date, trial_ends_at)')
      .eq('measurements_token', measurementsTokenDigest(token))
      .maybeSingle();

    if (!customerData) {
      await recordFailure();
      return res.status(404).json({ error: 'Customer not found' });
    }
    // P6 (PLATFORM-17): nothing is written into a shop that is closed.
    {
      const { tenantAccessBlock } = await import('../tenantAccess.ts');
      if (tenantAccessBlock((customerData as any).tenant)) {
        return res.status(410).json({ error: 'Link unavailable' });
      }
    }

    // Checked against the shop's template (seen-measurement-templates-task.md) and
    // the groups it hid (seen-splash-pickers-style-groups-google-signup-task.md).
    const result = await linkMeasurementsToSave(supabaseAdmin, customerData as any, (req.body || {}).measurements);
    if (result.ok === false) {
      return res.status(400).json({ error: result.error });
    }
    // The customer's link never writes notes; the save function keeps the
    // tailor's notes already stored (save_public_measurements).
    delete (result.value as { fieldNotes?: unknown }).fieldNotes;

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
}
