import type express from 'express';
import { authenticate, authorize } from "../middleware/authMiddleware.ts";
import { captureServerException } from "../logger.ts";
import { internalError } from '../http';

export function registerSuperAdminOrderImagesRoutes(app: express.Express) {
  // The super admin's view of the ratings: the latest 100 (optionally only
  // "not useful"), with the shop's name, and the last 30 days' totals.
  // seen-order-images-upload-task.md, phase 5: a shop deleted for good, or its
  // data wiped, leaves no order photos behind (the bucket's own rules keep a
  // browser to its own shop, so this runs with the service role).
  app.delete("/api/super-admin/tenants/:tenantId/order-images", authenticate, authorize(['super_admin']), async (req: any, res) => {
    try {
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { removeTenantOrderImages } = await import("../orderImagesCleanup.ts");
      const removed = await removeTenantOrderImages(supabaseAdmin.storage.from('order-images') as any, String(req.params.tenantId));
      res.json({ ok: true, removed });
    } catch (err: any) {
      internalError(res, "Error removing a shop's order images:", err);
    }
  });
}

export function registerSentryTestRoutes(app: express.Express) {
  // اختبار حي (صندوق المحادثة في أسفل صفحة الإعدادات): يستخدم القيم غير
  // المحفوظة القادمة من الفورم مباشرة (مزوّد/نموذج/برومبت قد يكون المستخدم
  // غيّرها للتو)، وليس من القاعدة، حتى يرى السوبر أدمن أثر تعديلاته فوراً قبل
  // الحفظ. إن لم يُرسل حقل apiKey (المستخدم لم يكتب مفتاحاً جديداً في بطاقة
  // هذا المزوّد)، يقع رجوعاً على المفتاح المحفوظ فعلياً لهذا المزوّد.
  // seen-sentry-setup-task.md 8: the super admin's test error from the server
  // (with the browser's, from Settings). Reports whether Sentry is set here and
  // the event's id once it has been sent.
  app.post("/api/super-admin/sentry-test", authenticate, authorize(['super_admin']), async (req: any, res) => {
    const eventId = await captureServerException(new Error('Sentry test error (server)'), {
      context: 'sentry-test',
      tenantId: req.user?.tenantId,
    });
    res.json({ ok: true, enabled: Boolean(process.env.SENTRY_DSN), eventId: eventId ?? null });
  });
}
