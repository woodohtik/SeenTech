/**
 * How long a website visitor's request is kept (seen-trust-compliance-task.md,
 * phase 5 item 7; the founder's decision of 7 December 2026): the numbers the
 * privacy policy states. The database deletes by the same numbers --
 * saas_settings['leads_retention'], read by public.leads_retention_sweep()
 * (supabase/migrations/20270216000000_leads_retention.sql). Whoever changes
 * the setting changes these and the policy's version with it:
 * leadRetention.test.ts holds the two together at the migration's defaults.
 */
import type { LegalLang } from './legalDocuments';

/** Months after its last change that a request which did not become a customer is kept. */
export const LEAD_RETENTION_MONTHS = 12;
/** The most a waiting-list sign-up is kept from the day of signing up, whether its section opened or not. */
export const WAITLIST_MAX_MONTHS = 24;

const M = LEAD_RETENTION_MONTHS;
const MAX = WAITLIST_MAX_MONTHS;

/** The policy's paragraph, in its «مدة الاحتفاظ» section. */
export const LEAD_RETENTION_PARAGRAPH: Record<LegalLang, string> = {
  ar: `طلبات زوار الموقع («احجز عرضاً» و«سجل اهتمامك»): إذا لم يصبح صاحب الطلب عميلاً نحذف طلبه بعد ${M} شهراً من آخر تحديث عليه. المسجَّل في قائمة انتظار قسم لم يُفتح بعد نحتفظ بطلبه حتى يُفتح القسم ثم ${M} شهراً بعد فتحه، وبحد أقصى ${MAX} شهراً من تاريخ التسجيل.`,
  en: `Requests from website visitors (demo requests and waiting-list sign-ups): if the visitor does not become a customer, we delete the request ${M} months after it last changed. A sign-up on the waiting list of a section that has not opened yet is kept until the section opens and for ${M} months after that, and never longer than ${MAX} months from the day of signing up.`,
  ur: `ویب سائٹ کے زائرین کی درخواستیں (ڈیمو کی درخواست اور انتظار کی فہرست میں اندراج): اگر درخواست دینے والا گاہک نہ بنے تو ہم اس کی درخواست آخری تبدیلی کے ${M} ماہ بعد حذف کر دیتے ہیں۔ جو شعبہ ابھی نہیں کھلا اس کی انتظار کی فہرست کا اندراج شعبہ کھلنے تک اور اس کے بعد ${M} ماہ تک رکھا جاتا ہے، اور اندراج کی تاریخ سے زیادہ سے زیادہ ${MAX} ماہ تک۔`,
};
