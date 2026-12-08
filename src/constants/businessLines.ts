// The business's details as lines to show: under the public pages, in the landing
// page and the blog (written in at build time), and on the subscription receipt.
// A detail that is not known is left out -- there is no line for it, and nothing
// says «غير متوفر» (seen-trust-compliance-task.md, phase 1).
import { BUSINESS_INFO, supportPhoneDigits, type BusinessLang } from './businessInfo';

/** `whatsapp`: the number's digits, for the line that is the support WhatsApp (the drawer opens it; no link is built here). */
export type BusinessLine = { key: string; label: string; value: string; href?: string; ltr?: boolean; whatsapp?: string };

const LABELS: Record<BusinessLang, Record<string, string>> = {
  ar: { unified: 'الرقم الوطني الموحد', vat: 'الرقم الضريبي', address: 'العنوان الوطني', email: 'البريد', phone: 'واتساب الدعم', hours: 'الدعم', verified: 'توثيق المتجر' },
  en: { unified: 'Unified national number', vat: 'VAT number', address: 'National address', email: 'Email', phone: 'Support WhatsApp', hours: 'Support', verified: 'Store verification' },
  ur: { unified: 'متحدہ قومی نمبر', vat: 'VAT نمبر', address: 'قومی پتہ', email: 'ای میل', phone: 'سپورٹ واٹس ایپ', hours: 'سپورٹ', verified: 'اسٹور کی تصدیق' },
};

/** The legal name, as it heads the lines: the name alone, with no kind of company (the founder, 8 December 2026). */
export const businessHeading = (lang: BusinessLang): string => BUSINESS_INFO.legalName[lang];

export function businessLines(lang: BusinessLang, info: typeof BUSINESS_INFO | Record<string, any> = BUSINESS_INFO): BusinessLine[] {
  const l = LABELS[lang];
  const digits = info === BUSINESS_INFO ? supportPhoneDigits() : String(info.supportPhone ?? '').replace(/\D/g, '');
  const all: Array<BusinessLine | null> = [
    info.unifiedNumber ? { key: 'unified', label: l.unified, value: info.unifiedNumber, ltr: true } : null,
    info.vatNumber ? { key: 'vat', label: l.vat, value: info.vatNumber, ltr: true } : null,
    info.nationalAddress?.[lang] ? { key: 'address', label: l.address, value: info.nationalAddress[lang] } : null,
    info.email ? { key: 'email', label: l.email, value: info.email, href: `mailto:${info.email}`, ltr: true } : null,
    info.supportPhone ? { key: 'phone', label: l.phone, value: info.supportPhone, whatsapp: digits, ltr: true } : null,
    info.supportHours?.[lang] ? { key: 'hours', label: l.hours, value: info.supportHours[lang] } : null,
    info.storeVerificationUrl ? { key: 'verified', label: l.verified, value: info.storeVerificationUrl, href: info.storeVerificationUrl, ltr: true } : null,
  ];
  return all.filter((x): x is BusinessLine => x !== null);
}

/** The links under every public page, in order. */
export const LEGAL_LINKS: Record<BusinessLang, Array<{ href: string; label: string }>> = {
  ar: [{ href: '/privacy', label: 'سياسة الخصوصية' }, { href: '/terms', label: 'شروط الاستخدام' }, { href: '/refund', label: 'سياسة الاسترجاع' }, { href: '/cookies', label: 'سياسة الكوكيز' }],
  en: [{ href: '/privacy', label: 'Privacy policy' }, { href: '/terms', label: 'Terms of use' }, { href: '/refund', label: 'Refund policy' }, { href: '/cookies', label: 'Cookies policy' }],
  ur: [{ href: '/privacy', label: 'رازداری کی پالیسی' }, { href: '/terms', label: 'استعمال کی شرائط' }, { href: '/refund', label: 'رقم واپسی کی پالیسی' }, { href: '/cookies', label: 'کوکیز کی پالیسی' }],
};
export const COOKIE_SETTINGS_LABEL: Record<BusinessLang, string> = { ar: 'إعدادات الكوكيز', en: 'Cookie settings', ur: 'کوکیز کی ترتیبات' };
