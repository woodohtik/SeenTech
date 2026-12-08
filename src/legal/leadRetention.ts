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

/**
 * Years a demo request's phone (and email) stays on the list that stops a second free trial
 * (seen-legal-final-decisions-2026-12-07.md, decision 12). The database deletes by the same number:
 * saas_settings['trial_identities_retention'], read by public.trial_identities_retention_sweep().
 */
export const TRIAL_IDENTITY_YEARS = 3;

const M = LEAD_RETENTION_MONTHS;
const MAX = WAITLIST_MAX_MONTHS;
const Y = TRIAL_IDENTITY_YEARS;

/** The policy's paragraph, in its «مدة الاحتفاظ» section. */
export const LEAD_RETENTION_PARAGRAPH: Record<LegalLang, string> = {
  ar: `**طلبات زوار الموقع** («احجز عرضاً» و«سجل اهتمامك»): إذا لم يصبح صاحب الطلب عميلاً نحذف طلبه بعد ${M} شهراً من آخر تحديث عليه. المسجَّل في قائمة انتظار قسم لم يُفتح بعد نحتفظ بطلبه حتى يُفتح القسم ثم ${M} شهراً بعد فتحه، وبحد أقصى ${MAX} شهراً من تاريخ التسجيل.`,
  en: `**Requests from website visitors** (demo requests and waiting-list sign-ups): if the visitor does not become a customer, we delete the request ${M} months after it last changed. A sign-up on the waiting list of a section that has not opened yet is kept until the section opens and for ${M} months after that, and never longer than ${MAX} months from the day of signing up.`,
  ur: `**ویب سائٹ کے زائرین کی درخواستیں** (ڈیمو کی درخواست اور انتظار کی فہرست میں اندراج): اگر درخواست دینے والا گاہک نہ بنے تو ہم اس کی درخواست آخری تبدیلی کے ${M} ماہ بعد حذف کر دیتے ہیں۔ جو شعبہ ابھی نہیں کھلا اس کی انتظار کی فہرست کا اندراج شعبہ کھلنے تک اور اس کے بعد ${M} ماہ تک رکھا جاتا ہے، اور اندراج کی تاریخ سے زیادہ سے زیادہ ${MAX} ماہ تک۔`,
};

/**
 * What stays after the request is gone (the founder's decision of 7 December
 * 2026): the clean-up deletes from leads only, and a demo request's phone
 * (and email, when there is one) stays in trial_identities, written there by
 * trg_register_trial_identity() to stop a second free trial. A waiting-list
 * sign-up never reaches that list. A number leaves the list TRIAL_IDENTITY_YEARS
 * after its request (decision 12 of 7 December 2026).
 */
export const TRIAL_IDENTITY_PARAGRAPH: Record<LegalLang, string> = {
  ar: `بعد حذف طلب «احجز عرضاً» يبقى رقم الجوال (والبريد الإلكتروني إن وُجد) في قائمة تمنع تكرار التجربة المجانية، بدون الاسم أو تفاصيل الطلب، ونحذفه منها بعد ${Y} سنوات من تاريخ الطلب. المسجَّل في قائمة الانتظار لا يدخل رقمه في هذه القائمة.`,
  en: `After a demo request is deleted, its phone number (and email address, if one was given) stays on a list that prevents a second free trial, without the name or the details of the request, and we delete it from that list ${Y} years after the date of the request. A waiting-list sign-up is not put on that list.`,
  ur: `ڈیمو کی درخواست حذف ہونے کے بعد اس کا موبائل نمبر (اور ای میل، اگر دی گئی ہو) ایک ایسی فہرست میں رہتا ہے جو مفت آزمائش دوبارہ لینے سے روکتی ہے، نام یا درخواست کی تفصیلات کے بغیر، اور ہم اسے درخواست کی تاریخ کے ${Y} سال بعد اس فہرست سے حذف کر دیتے ہیں۔ انتظار کی فہرست کا اندراج اس فہرست میں شامل نہیں ہوتا۔`,
};
