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

/** An official account of Seen: `key` picks its drawing in the footer, `name` is how it is read out. */
export interface SocialProfile { key: string; name: string; url: string }

export const BUSINESS_INFO = {
  /** The legal name, as in the commercial register. */
  legalName: { ar: 'شركة سين تكنولوجي', en: 'Seen Technology Company', ur: 'سین ٹیکنالوجی کمپنی' },
  tradeName: { ar: 'سِين', en: 'Seen', ur: 'سین' },
  /** The name as it is written in a title, an address and the structured data: without the vowel mark. */
  siteName: 'سين',
  /** The other names Seen is looked for by (seen-geo-visibility-task.md, phase 1). */
  alternateNames: ['Seen', 'سين لإدارة محلات الخياطة'],
  /** «الرقم الوطني الموحد», by the name the certificate gives it. */
  unifiedNumber: '7055324813',
  /** Seen is not registered for VAT: no number, and no line for it. */
  vatNumber: null as string | null,
  nationalAddress: {
    ar: '3261 جامعة الملك عبدالعزيز 104، حي جامعة الملك عبدالعزيز، جدة 22252-7578، المملكة العربية السعودية',
    en: '3261 King Abdulaziz University 104, King Abdulaziz University District, Jeddah 22252-7578, Saudi Arabia',
    ur: '3261 کنگ عبدالعزیز یونیورسٹی 104، کنگ عبدالعزیز یونیورسٹی ڈسٹرکٹ، جدہ 22252-7578، سعودی عرب',
  },
  /** The same national address in the parts a postal address is given in (businessIdentity.test.ts holds the two together). */
  postal: { street: '3261 جامعة الملك عبدالعزيز 104، حي جامعة الملك عبدالعزيز', postalCode: '22252', countryCode: 'SA' },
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
  /**
   * Seen's official accounts: the structured data's sameAs, the icons under the
   * public pages and the «روابط» of llms.txt are this one list. Only an account
   * the founder has sent is written here -- never one that is expected or guessed.
   */
  socialProfiles: [
    { key: 'x', name: 'X', url: 'https://x.com/getseentech' },
    // Sent by the founder on 26 December 2026 (seen-clothing-direction-task.md, phase 3).
    { key: 'linkedin', name: 'LinkedIn', url: 'https://www.linkedin.com/company/getseentech' },
  ] as readonly SocialProfile[],
  /** Listings that say who Seen is, in the structured data's sameAs only: no icon, not in llms.txt's «روابط». */
  otherProfiles: ['https://www.crunchbase.com/organization/seen-seentech-io'] as readonly string[],
} as const;

/** The support number as a wa.me link wants it: digits only. */
export const supportPhoneDigits = (): string => BUSINESS_INFO.supportPhone.replace(/\D/g, '');
