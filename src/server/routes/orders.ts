import type express from 'express';
import { authenticate } from "../middleware/authMiddleware.ts";
import { asyncHandler } from '../http';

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

// كل أدوار MERCHANT_ROLE_KEYS (src/services/permissionService.ts) تملك
// orders.view افتراضياً -- بما فيها accountant وwarehouse_manager
// وbranch_manager (سقطت من نسخة أولى لهذه القائمة، فكانت النقطة تُفعَّل
// بنجاح من إعدادات الموظف بلا أي خطأ ظاهر، لكن لا تُرسل له push إشعار
// فعلياً أبداً). تقريب متعمَّد لصلاحية orders.view الفعلية بدل حساب الأدوار
// المخصّصة الكاملة (roles_permissions/role overrides) هنا؛ الموظف أصلاً
// اختار التفعيل بنفسه من إعداداته، وهذا الفحص طبقة أمان إضافية لا الوحيدة.
// موثَّق كتبسيط معروف في docs/reports/PUBLIC_TRACKING_SPEC.md.
const ORDERS_VIEW_ROLES = ['super_admin', 'owner', 'admin', 'manager', 'branch_manager', 'accountant', 'warehouse_manager', 'cashier', 'tailor'];

export function registerOrderStatusNotifyRoutes(app: express.Express) {
  app.post("/api/orders/:id/notify-status", authenticate, asyncHandler(async (req: any, res) => {
    const tenantId = req.user?.tenantId;
    const { id } = req.params;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });

    const { supabaseAdmin } = await import("../supabase-admin.ts");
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

    const { adminMessaging } = await import("../firebase-admin.ts");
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
}

export function registerOrderNewNotifyRoutes(app: express.Express) {
  // يُستدعى من العميل فور نجاح إنشاء طلب جديد (Orders.tsx، POS.tsx --
  // src/utils/orderNotify.ts) لإشعار الموظفين المشتركين. لا ينشئ الطلب ولا
  // يتوقف عليه؛ فشله معزول بنفس نمط notify-status أعلاه.
  app.post("/api/orders/:id/notify-new-order", authenticate, asyncHandler(async (req: any, res) => {
    const tenantId = req.user?.tenantId;
    const { id } = req.params;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });

    const { supabaseAdmin } = await import("../supabase-admin.ts");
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

    const { adminMessaging } = await import("../firebase-admin.ts");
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
}
