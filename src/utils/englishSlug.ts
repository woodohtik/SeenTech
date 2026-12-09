/**
 * An article's English address (seen-english-urls-task.md, decisions 2 and 4):
 * small English letters, digits and dashes. The blog screen suggests one from
 * the Arabic title, by the meaning of its words -- not by writing the Arabic
 * letters in English ones -- and the writer changes it before saving.
 *
 * The suggestion knows the words the blog is about (the shop, the thobe, the
 * order, the measurements, the seasons, the invoice). A word it does not know
 * is left out, so a title of other words gives a short suggestion or none, and
 * the writer types the address.
 */
export const ENGLISH_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ENGLISH_SLUG_WORDS = { min: 3, max: 6 } as const;
/** Parts of /blog/ that are pages of the blog itself. */
const TAKEN = new Set(['category', 'search', 'og']);

export const isEnglishSlug = (slug: unknown): slug is string => typeof slug === 'string' && slug.length <= 80 && ENGLISH_SLUG.test(slug) && !TAKEN.has(slug);

/** Two words that mean one thing together, looked for before single words. */
const PHRASES: Record<string, string> = {
  'محل خياطه': 'tailor-shop', 'محل الخياطه': 'tailor-shop', 'محلات الخياطه': 'tailor-shops', 'محل تفصيل': 'tailor-shop', 'محلات تفصيل': 'tailor-shops',
  'محل الثياب': 'thobe-shop', 'صاحب المحل': 'shop-owner', 'الفوتره الالكترونيه': 'e-invoicing', 'فاتوره الكترونيه': 'e-invoice',
  'موعد تسليم': 'delivery-date', 'مواعيد التسليم': 'delivery-dates', 'خطوه بخطوه': 'step-by-step', 'رمز qr': 'qr-code',
  'مشغل نسائي': 'womens-workshop', 'المشغل النسائي': 'womens-workshop', 'خياطه نسائي': 'womens-tailoring', 'خياطه رجالي': 'mens-tailoring',
  'وزاره التجاره': 'commerce-ministry', 'وزاره البلديات': 'municipal-ministry', 'ضريبه القيمه': 'vat', 'نقطه البيع': 'pos',
};

const WORDS: Record<string, string> = {
  كيف: 'how-to', ليش: 'why', لماذا: 'why', متي: 'when', وين: 'where', اين: 'where', ايش: 'what', ماذا: 'what', كم: 'how-many', هل: '',
  دليل: 'guide', طريقه: 'how-to', خطه: 'plan', نموذج: 'template', قائمه: 'checklist', مقارنه: 'comparison', اسئله: 'questions', سؤال: 'questions',
  اخطاء: 'mistakes', خطا: 'mistake', اسباب: 'causes', مراحل: 'stages', مرحله: 'stage', خطوات: 'steps', ارقام: 'numbers', بيانات: 'data', معادله: 'formula', اختبار: 'test',
  محل: 'shop', محلات: 'shops', مشغل: 'workshop', فرع: 'branch', فروع: 'branches', صاحب: 'owner', اصحاب: 'owners',
  خياط: 'tailor', خياطين: 'tailors', خياطه: 'tailoring', تفصيل: 'tailoring', كاشير: 'cashier', موظف: 'staff', موظفين: 'staff',
  زبون: 'customer', زبائن: 'customers', زبونه: 'customer', عميل: 'customer', عملاء: 'customers',
  ثوب: 'thobe', ثياب: 'thobes', عبايه: 'abaya', عبايات: 'abayas', فستان: 'dress', فساتين: 'dresses', قماش: 'fabric', اقمشه: 'fabrics',
  ستاره: 'curtain', ستائر: 'curtains', تنجيد: 'upholstery', كنب: 'sofa', مجالس: 'majlis', تطريز: 'embroidery',
  ياقه: 'collar', كبك: 'cuff', جيب: 'pocket', مقاس: 'measurement', مقاسات: 'measurements', قياس: 'measuring', متر: 'tape',
  طلب: 'order', طلبات: 'orders', استلام: 'intake', تسليم: 'delivery', موعد: 'date', مواعيد: 'appointments', تاخير: 'delays',
  تعديل: 'alteration', اعاده: 'rework', بروفه: 'fitting', تركيب: 'installation', معاينه: 'site-visit',
  عربون: 'deposit', مبلغ: 'amount', متبقي: 'balance', سعر: 'price', اسعار: 'prices', تكلفه: 'cost', كلفه: 'cost', يكلف: 'cost', دفع: 'payment',
  فاتوره: 'invoice', فواتير: 'invoices', فوتره: 'invoicing', ضريبه: 'tax', زاتكا: 'zatca', ربط: 'integration',
  برنامج: 'software', برامج: 'software', نظام: 'system', منصه: 'platform', سين: 'seen', واتساب: 'whatsapp', دفتر: 'notebook', ورقه: 'paper', جوال: 'phone', مكالمات: 'calls',
  رمضان: 'ramadan', عيد: 'eid', موسم: 'season', شتوي: 'winter', صيفي: 'summer', عرس: 'wedding', مناسبه: 'occasion', مناسبات: 'occasions',
  سعوديه: 'saudi', رياض: 'riyadh', جده: 'jeddah', مجاني: 'free', رجالي: 'mens', نسائي: 'womens', جاهز: 'ready', جاهزه: 'ready', جديد: 'new',
  تسجل: 'recording', تسجيل: 'recording', تتابع: 'tracking', متابعه: 'tracking', تختار: 'choosing', اختيار: 'choosing', تفتح: 'opening', تفتحين: 'opening', فتح: 'opening',
  تحدد: 'setting', تحفظ: 'saving', تمنع: 'preventing', ترتب: 'organizing', تنظم: 'organizing', تجهيز: 'preparing', تستعد: 'preparing', توزيع: 'assigning',
  اداره: 'management', شغل: 'work', صور: 'photos', صوره: 'photo', موديل: 'design', عينات: 'samples', كتالوج: 'catalog', اشتراطات: 'requirements',
  قبل: 'before', بعد: 'after', بدون: 'without', كل: 'every', شهر: 'month', يوم: 'day', اليوم: 'today', دقيقه: 'minute', دقايق: 'minutes', سانتي: 'cm',
};

/** A word as the lists hold it: no marks, one alef, «ه» for «ة», «ي» for «ى», and the digits English. */
const plain = (word: string) => word.toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

/** The word with what Arabic puts before it taken off, widest first: «وبالمحل» -> «محل». */
function known(word: string): string | undefined {
  if (word in WORDS) return WORDS[word];
  for (const lead of ['وال', 'بال', 'لل', 'ال', 'و', 'ب', 'ل']) {
    if (word.startsWith(lead) && word.length - lead.length >= 3 && word.slice(lead.length) in WORDS) return WORDS[word.slice(lead.length)];
  }
  return undefined;
}

/** An English address suggested from an Arabic title, six words at the most; empty when it knows none of the words. */
export function suggestEnglishSlug(title: string): string {
  const words = title.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).map(plain);
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const pair = i + 1 < words.length ? PHRASES[`${words[i]} ${words[i + 1]}`] : undefined;
    const english = pair ?? (/^[a-z0-9]+$/.test(words[i]) ? words[i] : known(words[i]));
    if (pair) i++;
    if (english && out[out.length - 1] !== english) out.push(english);
  }
  return out.join('-').split('-').slice(0, ENGLISH_SLUG_WORDS.max).join('-');
}
