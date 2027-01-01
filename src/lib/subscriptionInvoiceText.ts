import type { BusinessLang } from '../constants/businessInfo';

/**
 * The subscription invoice's words in the three languages (the founder's, 1 January 2027). They are here and not in
 * the locale files because the invoice shows two languages at once, and the app loads one. The words the page shows
 * too (the number, the date, the amount paid, the plans) are held to the locale files by subscriptionReceipt.test.ts.
 */
export type InvoiceText = {
  title: string; number: string; date: string; method: string; from: string; to: string; unifiedNumber: string;
  item: string; start: string; end: string; amount: string; paidInFull: string; inWords: string; reference: string;
  price: string; discount: string; paid: string; refundTitle: string; thanks: string; riyal: string;
  /** After the plan's name: «، سنة». */
  year: string; month: string; comma: string;
  /** The plans the platform shipped, by planText.ts's keys. None in Arabic: their stored names are Arabic. */
  plans: { free: string; basic: string } | null;
};

export const INVOICE_TEXT: Record<BusinessLang, InvoiceText> = {
  ar: {
    title: 'فاتورة اشتراك', number: 'رقم الفاتورة', date: 'تاريخ التعاقد', method: 'طريقة الدفع', from: 'من', to: 'إلى', unifiedNumber: 'الرقم الوطني الموحد',
    item: 'البيان', start: 'من تاريخ', end: 'إلى تاريخ', amount: 'المبلغ', paidInFull: 'مدفوع بالكامل', inWords: 'المبلغ كتابةً', reference: 'مرجع الدفع',
    price: 'السعر', discount: 'الخصم', paid: 'المبلغ المدفوع', refundTitle: 'ضمان الاسترجاع', thanks: 'شكراً لثقتك في سين', riyal: 'ريال',
    year: 'سنة', month: 'شهر', comma: '، ', plans: null,
  },
  en: {
    title: 'Subscription Invoice', number: 'Invoice no.', date: 'Contract date', method: 'Payment method', from: 'From', to: 'To', unifiedNumber: 'Unified national number',
    item: 'Description', start: 'Start', end: 'End', amount: 'Amount', paidInFull: 'Paid in full', inWords: 'Amount in words', reference: 'Payment reference',
    price: 'Price', discount: 'Discount', paid: 'Amount paid', refundTitle: 'Refund guarantee', thanks: 'Thank you for trusting Seen', riyal: 'SAR',
    year: '1 year', month: '1 month', comma: ', ', plans: { free: 'Free plan', basic: 'Basic plan' },
  },
  ur: {
    title: 'سبسکرپشن انوائس', number: 'انوائس نمبر', date: 'معاہدے کی تاریخ', method: 'ادائیگی کا طریقہ', from: 'منجانب', to: 'بنام', unifiedNumber: 'متحدہ قومی نمبر',
    item: 'تفصیل', start: 'تاریخ آغاز', end: 'تاریخ اختتام', amount: 'رقم', paidInFull: 'مکمل ادا شدہ', inWords: 'رقم الفاظ میں (عربی)', reference: 'ادائیگی کا حوالہ',
    price: 'قیمت', discount: 'رعایت', paid: 'ادا شدہ رقم', refundTitle: 'رقم واپسی کی ضمانت', thanks: 'سین پر اعتماد کا شکریہ', riyal: 'ریال',
    year: 'ایک سال', month: 'ایک ماہ', comma: '، ', plans: { free: 'مفت پلان', basic: 'بنیادی پلان' },
  },
};
