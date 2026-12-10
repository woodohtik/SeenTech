// The words around a legal text on its page: the draft line, the date, the note on
// a translated page, the list of headings, and each page's description for search
// engines. None of it is part of the texts themselves (src/legal/texts/).
import type { LegalKind, LegalLang } from './legalDocuments';

export const LEGAL_CHROME: Record<LegalLang, {
  draft: string; updated: string; version: string; contents: string; print: string;
  /** The page's path (seen-site-chrome-unify-task.md, phase 3): «الرئيسية / …», and the language's buttons. */
  home: string; trail: string; language: string;
  /** «12 قسم · قراءة 8 دقائق»: the sections, and the minutes at 200 words a minute. */
  length: (sections: number, minutes: number) => string;
  /** On a translated page: the Arabic is the text that counts (decision 24). */
  translation: string; arabicLink: string;
  description: Record<LegalKind, string>;
}> = {
  ar: {
    draft: 'مسودة — هذه النصوص معروضة للمراجعة ولم تُنشر بعد.',
    updated: 'آخر تحديث', version: 'النسخة', contents: 'في هذه الصفحة', print: 'طباعة',
    home: 'الرئيسية', trail: 'مسار الصفحة', language: 'اللغة',
    length: (n, m) => `${n} قسم · قراءة ${m} دقائق`,
    translation: '', arabicLink: '',
    description: {
      privacy: 'ما البيانات التي تجمعها سِين، ولماذا، ومن يعالجها وأين، وكم تبقى، وحقوقك فيها.',
      terms: 'الاتفاق بينك وبين سِين: الحساب، التجربة المجانية، الاشتراك والأسعار، بياناتك، وحدود المسؤولية.',
      refund: 'ضمان استرجاع 30 يوماً، ومتى نعيد المبلغ، وكيف تطلب، وكيف يرجع.',
      cookies: 'ما يحفظه سِين في متصفحك ولماذا، واختيارك فيه.',
    },
  },
  en: {
    draft: 'Draft — these texts are shown for review and have not been published yet.',
    updated: 'Last updated', version: 'Version', contents: 'On this page', print: 'Print',
    home: 'Home', trail: 'Breadcrumb', language: 'Language',
    length: (n, m) => `${n} sections · ${m} min read`,
    translation: 'This is a translation. The Arabic version is the authoritative one where the two differ.',
    arabicLink: 'Read the Arabic version',
    description: {
      privacy: 'What data Seen collects and why, who processes it and where, how long it is kept, and your rights over it.',
      terms: 'The agreement between you and Seen: the account, the free trial, subscription and prices, your data, and the limits of liability.',
      refund: 'The 30-day refund guarantee, when we return the amount, how to ask, and how it is returned.',
      cookies: 'What Seen keeps in your browser and why, and your choice over it.',
    },
  },
  ur: {
    draft: 'مسودہ — یہ متن جائزے کے لیے دکھائے گئے ہیں اور ابھی شائع نہیں ہوئے۔',
    updated: 'آخری تازہ کاری', version: 'ورژن', contents: 'اس صفحے میں', print: 'پرنٹ کریں',
    home: 'مرکزی صفحہ', trail: 'صفحے کا راستہ', language: 'زبان',
    length: (n, m) => `${n} حصے · ${m} منٹ کا مطالعہ`,
    translation: 'یہ ترجمہ ہے۔ دونوں میں اختلاف کی صورت میں عربی ورژن معتبر ہے۔',
    arabicLink: 'عربی ورژن پڑھیں',
    description: {
      privacy: 'سین کون سا ڈیٹا جمع کرتا ہے اور کیوں، اسے کون اور کہاں پروسیس کرتا ہے، کب تک رکھا جاتا ہے، اور اس پر آپ کے حقوق۔',
      terms: 'آپ کے اور سین کے درمیان معاہدہ: اکاؤنٹ، مفت آزمائش، سبسکرپشن اور قیمتیں، آپ کا ڈیٹا، اور ذمہ داری کی حدود۔',
      refund: '30 دن کی رقم واپسی کی ضمانت، ہم رقم کب واپس کرتے ہیں، درخواست کیسے کریں، اور رقم کیسے واپس ہوتی ہے۔',
      cookies: 'سین آپ کے براؤزر میں کیا محفوظ کرتا ہے اور کیوں، اور اس میں آپ کا انتخاب۔',
    },
  },
};
