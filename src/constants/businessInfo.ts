/**
 * The business behind Seen, written once (seen-trust-compliance-task.md, phase 1;
 * the values are section 1 of the founder's final texts of 7 December 2026). The
 * legal pages, the public pages' footer, the support links and the subscription
 * receipt read it from here, so the name and the address cannot differ between
 * two pages.
 *
 * A value that is not known yet is null, and its line is not shown anywhere --
 * never «غير متوفر». Source: the commercial registration certificate and the
 * national address proof. The proof's own number and the address account's number
 * are not published and are not to be written here.
 */
export type BusinessLang = 'ar' | 'en' | 'ur';

export const BUSINESS_INFO = {
  /** The legal name, as in the commercial register. */
  legalName: { ar: 'شركة سين تكنولوجي', en: 'Seen Technology Company', ur: 'سین ٹیکنالوجی کمپنی' },
  entityType: {
    ar: 'شركة ذات مسؤولية محدودة (شخص واحد)',
    en: 'Limited liability company (single shareholder)',
    ur: 'محدود ذمہ داری کی کمپنی (ایک شخص)',
  },
  tradeName: { ar: 'سِين', en: 'Seen', ur: 'سین' },
  /** «الرقم الوطني الموحد», by the name the certificate gives it. */
  unifiedNumber: '7055324813',
  /** Seen is not registered for VAT: no number, and no line for it. */
  vatNumber: null as string | null,
  nationalAddress: {
    ar: '3261 جامعة الملك عبدالعزيز 104، حي جامعة الملك عبدالعزيز، جدة 22252-7578، المملكة العربية السعودية',
    en: '3261 King Abdulaziz University 104, King Abdulaziz University District, Jeddah 22252-7578, Saudi Arabia',
    ur: '3261 کنگ عبدالعزیز یونیورسٹی 104، کنگ عبدالعزیز یونیورسٹی ڈسٹرکٹ، جدہ 22252-7578، سعودی عرب',
  },
  shortAddress: 'JAAA3261',
  city: { ar: 'جدة', en: 'Jeddah', ur: 'جدہ' },
  country: { ar: 'المملكة العربية السعودية', en: 'Saudi Arabia', ur: 'سعودی عرب' },
  email: 'info@seentech.io',
  /** The support mobile and WhatsApp number. */
  supportPhone: '+966539997274',
  supportHours: {
    ar: 'عبر واتساب والبريد. نرد خلال يوم عمل واحد (الأحد إلى الخميس)',
    en: 'By WhatsApp and email. We reply within one working day (Sunday to Thursday)',
    ur: 'واٹس ایپ اور ای میل کے ذریعے۔ ہم ایک کاروباری دن میں جواب دیتے ہیں (اتوار تا جمعرات)',
  },
  /** The store's verification link at the Saudi Business Center: empty until the founder verifies the site. */
  storeVerificationUrl: null as string | null,
  website: 'https://www.seentech.io',
} as const;

/** The support number as a wa.me link wants it: digits only. */
export const supportPhoneDigits = (): string => BUSINESS_INFO.supportPhone.replace(/\D/g, '');
