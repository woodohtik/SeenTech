const TRACKING_ATTEMPTS_PER_MINUTE = 20;
// مشترك بين GET (قراءة الحالة) وPOST (تسجيل اشتراك الإشعارات) على نفس
// المسار -- كلاهما تخمين محتمل لتوكِنات عشوائية فيستحقان نفس الحماية.
// يزيد العدّاد فقط عند الاستدعاء بـ recordFailure=true (طلب بتوكِن غير
// موجود)، حتى لا يُعاقَب عميل شرعي يعيد تحميل/يعيد تفعيل الإشعارات لطلبه
// الصحيح.
//
// فحص "هل تجاوز الحد" أدناه قراءة عادية (قد تكون متأخرة جزء من ثانية تحت
// تزامن عالٍ -- مقبول، مجرد حد سريع لتفادي عمل إضافي). الزيادة الفعلية عبر
// increment_tracking_attempt (RPC ذرّية، 20260904010000) وليس upsert
// قراءة-ثم-كتابة، حتى لا تتراكم محاولتان متزامنتان على نفس count القديم
// بدل الزيادة الصحيحة.
async function checkTrackingRateLimit(
  supabaseAdmin: any,
  ip: string
): Promise<{ allowed: boolean; recordFailure: () => Promise<void> }> {
  const { data: rec } = await supabaseAdmin.from('tracking_attempts').select('*').eq('ip', ip).maybeSingle();
  const recActive = !!rec && new Date(rec.reset_at).getTime() > Date.now();
  const allowed = !(recActive && rec.count >= TRACKING_ATTEMPTS_PER_MINUTE);
  return {
    allowed,
    recordFailure: async () => {
      await supabaseAdmin.rpc('increment_tracking_attempt', { p_ip: ip });
    },
  };
}
// بحث الجوال قبل تسجيل الدخول (Login.tsx، دخول برقم الجوال بدل البريد):
// كان استعلاماً مباشراً من المتصفح على staff/tailor_requests بلا جلسة --
// RLS على الجدولين تشترط app_current_uid() غير NULL على SELECT، فالاستعلام
// غير المُصادَق عليه كان يُرجع صفراً صفوف دائماً (تسجيل الدخول بالجوال معطَّل
// فعلياً)، لا "تسريب حصر أرقام" كما افترض ملف المراجعة -- لكن حلّها الصحيح
// نفسه: بحث خادمي واحد عبر supabaseAdmin (يتجاوز RLS بأمان) بمعدّل محدود،
// بدل فتح RLS للقراءة العامة بالجوال (وهذا كان سيُنشئ فعلاً ثغرة حصر أرقام
// حقيقية لم تكن موجودة).
const PHONE_LOOKUP_ATTEMPTS_PER_MINUTE = 10;
// Security audit 2026-10-25, fingerprint
// server.ts:381:lookup-email-by-phone-pii-oracle: checkPhoneLookupRateLimit's
// counter was only ever incremented on a miss (recordFailure was called by
// the 404 branch alone) -- the exact harvesting scenario this limiter exists
// to stop (sweeping a list of real phone numbers) was completely unthrottled,
// since every successful lookup never counted against the limit. The read
// also silently dropped any DB error (`const { data: rec } = ...`), failing
// open. recordAttempt() below is now called on every outcome, and a read
// error fails closed (treated as already at the limit) instead of allowed.
async function checkPhoneLookupRateLimit(
  supabaseAdmin: any,
  ip: string
): Promise<{ allowed: boolean; recordAttempt: () => Promise<void> }> {
  const { data: rec, error } = await supabaseAdmin.from('auth_phone_lookup_attempts').select('*').eq('ip', ip).maybeSingle();
  if (error) {
    return { allowed: false, recordAttempt: async () => {} };
  }
  const recActive = !!rec && new Date(rec.reset_at).getTime() > Date.now();
  const allowed = !(recActive && rec.count >= PHONE_LOOKUP_ATTEMPTS_PER_MINUTE);
  return {
    allowed,
    recordAttempt: async () => {
      await supabaseAdmin.rpc('increment_auth_phone_lookup_attempt', { p_ip: ip });
    },
  };
}

export { TRACKING_ATTEMPTS_PER_MINUTE, checkTrackingRateLimit, PHONE_LOOKUP_ATTEMPTS_PER_MINUTE, checkPhoneLookupRateLimit };
