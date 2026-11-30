import express from "express";
import { userErrorBody } from './userErrors';
import { captureServerException, logger } from "./logger.ts";

// Express 4 لا يمرّر رفض Promise غير ملتقط من معالج async إلى next(err)
// تلقائياً -- فيفلت من middleware معالجة الأخطاء العام أسفل الملف ويبقى
// الطلب معلّقًا حتى ينتهي وقت دالة Vercel. استخدم هذا الغلاف لأي مسار async
// جديد لا يغلّف جسمه بـ try/catch بنفسه (معظم المسارات الحالية تفعل ذلك
// يدويًا، فهذا مخصص للمسارات المستقبلية).
function asyncHandler(
  fn: (req: express.Request, res: express.Response, next: express.NextFunction) => Promise<any>
) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
// req.ip (وليس قراءة X-Forwarded-For يدوياً) -- Express مع `trust proxy: 1`
// أعلاه يثق بقفزة وكيل Vercel الواحدة فقط ويشتق العنوان من الطرف الصحيح من
// سلسلة الترويسة، فلا يقدر الطالب تزييف عنوانه بوضع قيمة مزوَّرة في أول
// الترويسة (كانت القراءة اليدوية السابقة تأخذ أول قيمة في القائمة، وهي
// بالضبط ما يتحكم به الطالب).
function clientIp(req: express.Request): string {
  return req.ip || 'unknown';
}
// SECURITY (seen-deep-technical-audit.md High #6): a raw Postgres/Supabase
// error.message can leak schema details (table/column names, constraint
// names) to the client. Internal routes should log the real error server-side
// and send the client a generic message -- same pattern already used by the
// public-facing routes above (e.g. /api/public/order-tracking's 500 handler).
//
// seen-deep-technical-audit.md High #11: most routes catch their own errors
// and respond directly instead of calling next(err), so they never reached
// the global error-handling middleware (the only place that called
// captureServerException) -- meaning most 500s would never have reached
// Sentry even with a real DSN configured. Routed through here too now, so
// every caller of this helper reports the same way the global handler does.
// Still a safe no-op with no DSN set (see src/server/logger.ts).
function internalError(res: express.Response, context: string, err: unknown): express.Response {
  logger.error({ err }, context);
  captureServerException(err, { context });
  return res.status(500).json(userErrorBody(res.req, 'server'));
}

export { asyncHandler, clientIp, internalError };
