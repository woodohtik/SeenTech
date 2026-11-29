import type express from 'express';
import { asyncHandler, clientIp } from '../http';
import { checkPhoneLookupRateLimit } from '../rateLimits';

export function registerAuthRoutes(app: express.Express) {
  // P6: sign-in by phone number. The phone and the password come in together
  // and a session goes out; the browser never receives the account's email,
  // and a wrong phone and a wrong password get the same answer. Limited per
  // IP and per phone number.
  app.post("/api/auth/sign-in-with-phone", asyncHandler(async (req, res) => {
    const { supabaseAdmin } = await import("../supabase-admin.ts");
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
}
