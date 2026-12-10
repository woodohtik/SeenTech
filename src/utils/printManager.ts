/**
 * printManager.ts
 * ------------------------------------------------------------------
 * محرك الطباعة الموحّد لنظام سين POS.
 *
 * الطباعة تمر عبر مسارين، بهذا الترتيب:
 *
 *   1) **طباعة صامتة** (ESC/POS مباشرة) — لا تظهر أي نافذة إطلاقاً.
 *      تعمل فقط عندما تكون هناك طابعة حرارية مربوطة فعلياً
 *      (USB / سيريال / بلوتوث / شبكة / وسيط سين / RawBT).
 *
 *   2) **مربع حوار الطباعة** — بناء مستند معزول داخل iframe ثم فتح
 *      مربع الحوار. هذا هو المسار الاحتياطي دائماً.
 *
 *    كانت الطباعة الصامتة محذوفة سابقاً لسببين، وكلاهما معالَج الآن:
 *      • البطء: كانت كل فاتورة تنتظر فشل محاولات USB/بلوتوث/وسيط قبل
 *        فتح مربع الحوار. الآن: لا تُجرَّب أصلاً إن لم تكن هناك طابعة
 *        مربوطة، ولها مهلة قصوى صريحة، ويوقفها قاطع دائرة بعد فشلين
 *        متتاليين لبقية الجلسة.
 *      • اختلاف الشكل: المسار الصامت يطبع صورة نقطية بعرض الطابعة، وقد
 *        يختلف قليلاً عن مخرَج مربع الحوار. يمكن للمستخدم تعطيل الطباعة
 *        الصامتة من إعدادات الطابعة إن أراد الشكل الأول حرفياً.
 *
 *    للورق العادي (A4/A5) لا تنطبق أوامر ESC/POS. الطباعة بلا نافذة هناك
 *    تتحقق بتشغيل المتصفح بوضع `--kiosk-printing` — انظر `kiosk-print/`.
 *
 * ------------------------------------------------------------------
 * ضمان تطابق الشكل على كل الأجهزة (ويندوز / أندرويد / تابلت):
 *   • أبعاد المستند مُثبّتة بالمليمتر (وليس بنسبة مئوية أو بعرض الشاشة).
 *   • عرض الـ iframe يساوي عرض منطقة الطباعة الفعلية بالبكسل، فيتم
 *     تخطيط الصفحة بنفس الطريقة على كل جهاز.
 *   • تعطيل تكبير النص التلقائي في كروم أندرويد
 *     (text-size-adjust) — كان يُضخّم/يُصغّر الخطوط ويكسر التنسيق.
 *   • هوامش @page صريحة لكل مقاس، فلا تُضاف هوامش المتصفح الافتراضية
 *     الكبيرة أعلى وأسفل الفاتورة.
 * ------------------------------------------------------------------
 */

import i18n from 'i18next';
import { PrintError, printCodeForTransport, shownPrintMessage, type PrintErrorCode } from './printError';
import { getInvoiceLayout, paperSizeFromLayout } from '../lib/invoiceLayout';

// مراجعة-الفريق-التقني-الكامل-2026-10-19.md (نتيجة أمنية حرجة): أي نص يُحقَن
// مباشرة في قالب HTML خام يُمرَّر لـ printHtmlContent/printHtmlContentDetailed
// ينتهي -- عند فشل iframe.srcdoc -- في `window.open('', ...)` التي ترث نفس
// أصل التطبيق (printElementDetailed/printHtmlContentDetailed أدناه)، بخلاف
// srcdoc المعزول. أي حقل حر يُدخله مستخدم (ملاحظات، اسم مورد...) يُمرَّر لقالب
// كهذا دون تهريب هو XSS مخزَّن قادر على سرقة توكِن الجلسة من localStorage.
// استخدم هذه الدالة على كل قيمة نصية مصدرها بيانات المستخدم قبل الحقن في أي
// قالب HTML هنا -- لا بديل آمن غيرها طالما القالب نص خام لا DOM مُهرَّب فعلاً.
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type PrintPaperSize = '80mm' | '58mm' | 'A4' | 'A5';

export interface PrintOptions {
  paperSize?: PrintPaperSize;
  title?: string;
  autoCloseDelay?: number;
  /**
   * فرض مربع حوار الطباعة وتخطي المسار الصامت المباشر
   * (USB/Serial/Bluetooth/Network/وسيط). يستخدمه اختبار الطباعة في
   * صفحة الإعدادات لاختبار مربع الحوار تحديداً.
   */
  skipRawDevice?: boolean;
  /** عدد النسخ (للطباعة المباشرة فقط) */
  copies?: number;
  /** فتح درج النقود بعد الطباعة (للطباعة المباشرة فقط) */
  openCashDrawer?: boolean;
}

export type PrintMethod =
  | 'raw-usb'
  | 'raw-serial'
  | 'raw-bluetooth'
  | 'raw-network'
  | 'raw-relay'
  | 'raw-agent'
  | 'dialog-iframe'
  | 'dialog-popup'
  | 'dialog-window'
  | 'none';

export interface PrintResult {
  ok: boolean;
  method: PrintMethod;
  /** رسالة مترجمة جاهزة للعرض للمستخدم */
  message: string;
  /** تفاصيل الخطأ الفني إن وُجد (للسجل فقط، لا تُعرض) */
  error?: string;
  /** seen-friendly-errors-everywhere-task.md: on a failure, the code for support. */
  code?: PrintErrorCode;
  /** On a failure: `message` is our own text, safe to show (toastError(result)). */
  friendly?: true;
  userErrorKind?: 'printer';
}

/** A failed print, as the screens show it: our text and a code. */
const failed = (code: PrintErrorCode) => ({ ok: false as const, code, friendly: true as const, userErrorKind: 'printer' as const });

/* ================================================================
   1) أدوات مساعدة عامة
   ================================================================ */

export const DOT_WIDTH: Record<string, number> = {
  '58mm': 384, // 203dpi
  '80mm': 576,
  A4: 1240,
  A5: 874,
};

export const isThermal = (size: string) => size === '58mm' || size === '80mm';

/** 1mm = 96/25.4 بكسل CSS — نسبة ثابتة في كل المتصفحات والأنظمة. */
export const MM_TO_PX = 96 / 25.4;

/**
 * هندسة الورق: عرض الورقة، هامش الصفحة، والحشو الداخلي.
 *
 * هذه الأرقام هي **المرجع الوحيد** لشكل الفاتورة على كل الأجهزة. القيم
 * الحرارية مطابقة تماماً لما كان يُطبع على الويندوز (المرجع الذي طلبه
 * المستخدم)، والورق العادي بهامش صغير 8mm بدل هوامش المتصفح الافتراضية.
 */
export interface PaperGeometry {
  /** ما يُمرَّر إلى @page size */
  pageSize: string;
  /** هامش @page بالمليمتر */
  marginMm: number;
  /** عرض منطقة المحتوى بالمليمتر (عرض الورقة ناقص الهوامش) */
  contentMm: number;
  /** حشو داخلي للجذر */
  rootPadding: string;
  thermal: boolean;
}

export const getPaperGeometry = (size: PrintPaperSize): PaperGeometry => {
  switch (size) {
    case '58mm':
      return { pageSize: '58mm auto', marginMm: 0.5, contentMm: 57, rootPadding: '0.5mm 0.6mm', thermal: true };
    case 'A5':
      return { pageSize: 'A5', marginMm: 5, contentMm: 138, rootPadding: '3mm 5mm', thermal: false };
    case 'A4':
      return { pageSize: 'A4', marginMm: 6, contentMm: 198, rootPadding: '4mm 6mm', thermal: false };
    case '80mm':
    default:
      return { pageSize: '80mm auto', marginMm: 0.5, contentMm: 79, rootPadding: '0.5mm 0.8mm', thermal: true };
  }
};

/** عرض منطقة الطباعة بالبكسل — يُستخدم لعرض الـ iframe حتى يتطابق التخطيط. */
export const layoutPxFor = (geo: PaperGeometry): number => Math.round(geo.contentMm * MM_TO_PX);

/** انتظار ظهور العنصر في DOM (قد يتأخر بسبب دورة رسم React). */
export const waitForElement = async (elementId: string, timeoutMs = 1500): Promise<HTMLElement | null> => {
  const started = Date.now();
  let el = document.getElementById(elementId);
  while (!el && Date.now() - started < timeoutMs) {
    await new Promise((r) => setTimeout(r, 50));
    el = document.getElementById(elementId);
  }
  return el;
};

/** الأصناف (classes) التي تُخفي العنصر في الشاشة ويجب إزالتها من النسخة المطبوعة. */
const HIDING_CLASS_RE =
  /^(hidden|invisible|opacity-0|pointer-events-none|sr-only|fixed|absolute|z-\[?\d+\]?|max-h-\S+|overflow-\S+|-?(left|top|right|bottom)-\S+)$/;

const stripHidingClasses = (el: HTMLElement) => {
  if (!el.classList || !el.classList.length) return;
  Array.from(el.classList).forEach((c) => {
    if (HIDING_CLASS_RE.test(c)) el.classList.remove(c);
  });
  const s = el.style;
  if (s.display === 'none') s.display = 'block';
  if (s.visibility === 'hidden') s.visibility = 'visible';
  if (s.opacity && Number(s.opacity) === 0) s.opacity = '1';
  s.removeProperty('max-height');
};

/**
 * تجميع كل تنسيقات الصفحة (CSS) لإدراجها في مستند الطباعة.
 * بدون هذه الخطوة تخرج الفاتورة بلا أي تنسيق (كان هذا أحد أسباب الورق الفارغ).
 */
let cachedAppCss: string | null = null;
const collectAppCss = (): { css: string; links: string[] } => {
  const links: string[] = [];

  if (cachedAppCss !== null) {
    document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]').forEach((l) => {
      if (l.href && new URL(l.href, location.href).origin !== location.origin) links.push(l.href);
    });
    return { css: cachedAppCss, links };
  }

  let css = '';
  Array.from(document.styleSheets).forEach((sheet) => {
    const href = (sheet as CSSStyleSheet).href;
    try {
      if (href && new URL(href, location.href).origin !== location.origin) {
        links.push(href);
        return;
      }
      const rules = (sheet as CSSStyleSheet).cssRules;
      for (let i = 0; i < rules.length; i++) css += rules[i].cssText + '\n';
    } catch {
      // ورقة أنماط محجوبة (CORS) → نضيفها كرابط
      if (href) links.push(href);
    }
  });

  cachedAppCss = css;
  return { css, links };
};

/**
 * بناء نسخة قابلة للطباعة من العنصر:
 *  - إزالة أصناف الإخفاء
 *  - تحويل <canvas> (الباركود / QR) إلى <img> لأن innerHTML يفقد محتواها
 *  - تحويل مسارات الصور إلى مسارات مطلقة
 *  - نقل قيم الحقول (inputs) إلى نص ظاهر
 */
const buildPrintableClone = (element: HTMLElement): HTMLElement => {
  const clone = element.cloneNode(true) as HTMLElement;

  // 1) canvas → img (innerHTML/cloneNode لا ينقل بكسلات الرسم)
  const srcCanvases = element.querySelectorAll('canvas');
  const cloneCanvases = clone.querySelectorAll('canvas');
  srcCanvases.forEach((srcC, i) => {
    const target = cloneCanvases[i];
    if (!target) return;
    try {
      const c = srcC as HTMLCanvasElement;
      if (!c.width || !c.height) return;
      const img = document.createElement('img');
      img.src = c.toDataURL('image/png');
      const rect = c.getBoundingClientRect();
      img.style.width = `${Math.round(rect.width || c.width)}px`;
      img.style.height = 'auto';
      img.setAttribute('alt', '');
      target.replaceWith(img);
    } catch (e) {
      console.warn('[printManager] تعذر تحويل canvas إلى صورة:', e);
    }
  });

  // 2) SVG (بعض مكتبات الباركود تُخرج SVG) — تثبيت الأبعاد
  const srcSvgs = element.querySelectorAll('svg');
  const cloneSvgs = clone.querySelectorAll('svg');
  srcSvgs.forEach((s, i) => {
    const target = cloneSvgs[i] as SVGElement | undefined;
    if (!target) return;
    const rect = (s as SVGElement).getBoundingClientRect();
    if (rect.width && rect.height) {
      target.setAttribute('width', String(Math.round(rect.width)));
      target.setAttribute('height', String(Math.round(rect.height)));
    }
  });

  // 3) الصور → مسارات مطلقة
  clone.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src');
    if (src && !/^(data:|blob:|https?:)/i.test(src)) {
      try {
        img.setAttribute('src', new URL(src, location.href).href);
      } catch {
        /* تجاهل */
      }
    }
    img.setAttribute('loading', 'eager');
    img.removeAttribute('srcset');
  });

  // 4) الحقول → نص ثابت
  const srcFields = element.querySelectorAll('input, textarea, select');
  const cloneFields = clone.querySelectorAll('input, textarea, select');
  srcFields.forEach((f, i) => {
    const target = cloneFields[i];
    if (!target) return;
    if (f instanceof HTMLInputElement && (f.type === 'checkbox' || f.type === 'radio')) return;
    const value =
      f instanceof HTMLSelectElement
        ? f.options[f.selectedIndex]?.text || ''
        : (f as HTMLInputElement | HTMLTextAreaElement).value || '';
    const span = document.createElement('span');
    span.textContent = value;
    span.className = (target as HTMLElement).className || '';
    target.replaceWith(span);
  });

  // 5) إزالة العناصر غير المرغوبة
  clone.querySelectorAll('script, .no-print, [data-no-print]').forEach((n) => n.remove());

  // 6) إبطال الإخفاء على الجذر وعلى الأبناء المخفيين
  stripHidingClasses(clone);
  clone.querySelectorAll<HTMLElement>('*').forEach((child) => {
    const cls = child.className;
    if (typeof cls === 'string' && /(^|\s)(opacity-0|invisible|hidden)(\s|$)/.test(cls)) {
      stripHidingClasses(child);
    }
  });

  return clone;
};

/**
 * تجاوزات CSS الخاصة بمستند الطباعة — تصفّر حشو/هوامش أغلفة العرض داخل
 * التطبيق (p-4 / md:p-8 وغيرها، مضبوطة للعرض الشاشي لا للطباعة) وتضبط
 * عرض/حشو منطقة الطباعة بدقة. مُستخرجة كدالة مستقلة لأنها تُستخدم في
 * مسارين: مستند iframe/popup الكامل (`buildPrintDocument`) **وأيضاً** في
 * `rasterizeElement` للطباعة الصامتة — بدونها كانت نسخة الطباعة الصامتة
 * تُطبع بنفس حشو/هوامش المعاينة الشاشية الكبيرة بدل حشو الطباعة المضبوط.
 */
const buildPrintCss = (paperSize: PrintPaperSize): string => {
  const geo = getPaperGeometry(paperSize);
  const contentWidth = `${geo.contentMm}mm`;

  return `
/*
 * ⚠️ !important مقصود: تنسيقات التطبيق المنسوخة (في buildPrintDocument)
 * تحتوي قواعد @page خاصة بها (margin: 0 / size: auto) وكذلك قواعد @page
 * داخل قوالب الفواتير. بدون !important هنا قد تفوز إحداها فتُصفَّر هوامش
 * الورق العادي (A4/A5) ويتولّى المتصفح إضافة هوامشه الافتراضية الكبيرة.
 */
@page { size: ${geo.pageSize} !important; margin: ${geo.marginMm}mm !important; }

html {
  /*
   * ⚠️ حاسم للأندرويد: كروم أندرويد يُكبّر الخطوط تلقائياً (Font Boosting)
   * في المستندات المضمّنة، وهو سبب خروج الفاتورة بشكل مختلف ومضغوط على
   * التابلت. هذه القاعدة تُعطّله فيتطابق الشكل مع الويندوز.
   */
  -webkit-text-size-adjust: 100% !important;
  -moz-text-size-adjust: 100% !important;
  text-size-adjust: 100% !important;
}

html, body {
  margin: 0 !important;
  padding: 0 !important;
  background: #ffffff !important;
  color: #000000 !important;
  width: ${geo.thermal ? '100%' : contentWidth} !important;
  min-width: 0 !important;
  max-width: ${geo.thermal ? '100%' : contentWidth} !important;
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
  overflow: visible !important;
  visibility: visible !important;
  display: block !important;
  direction: rtl;
}

*, *::before, *::after {
  box-sizing: border-box;
  visibility: visible !important;
  animation: none !important;
  transition: none !important;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
  box-shadow: none !important;
  text-shadow: none !important;
  backdrop-filter: none !important;
  filter: none !important;
}

/* إبطال أي قاعدة إخفاء ورثناها من تنسيقات التطبيق */
#seen-print-root,
#seen-print-root *,
#print-area, #print-area *,
#sales-record-print-area, #sales-record-print-area *,
#pos-invoice-print-area, #pos-invoice-print-area *,
#receipt-printable-content, #receipt-printable-content *,
.printable-area, .printable-area * {
  visibility: visible !important;
  opacity: 1 !important;
}

/*
 * أغلفة الطباعة داخل التطبيق تحمل حشواً (p-4 / md:p-8) وارتفاعات
 * وتمريراً — كان ذلك يُنتج هامشاً كبيراً أعلى وأسفل الفاتورة عند
 * الطباعة من سجل المبيعات والفواتير الضريبية. نُصفّرها كلها هنا.
 */
#seen-print-root,
#print-area,
#sales-record-print-area,
#pos-invoice-print-area,
#receipt-printable-content,
.printable-area {
  display: block !important;
  position: static !important;
  inset: auto !important;
  transform: none !important;
  width: 100% !important;
  max-width: 100% !important;
  min-height: 0 !important;
  max-height: none !important;
  height: auto !important;
  overflow: visible !important;
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  border-radius: 0 !important;
  background: #ffffff !important;
  color: #000000 !important;
  pointer-events: auto !important;
}

#seen-print-root {
  width: ${geo.thermal ? '100%' : contentWidth} !important;
  max-width: ${geo.thermal ? '100%' : contentWidth} !important;
  padding: ${geo.rootPadding} !important;
  margin: 0 auto !important;
  box-sizing: border-box !important;
  font-family: 'Tajawal', 'Segoe UI', system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif;
  ${geo.thermal ? 'font-size: 8.5pt; line-height: 1.25;' : ''}
  color: #000000 !important;
  height: auto !important;
  min-height: 0 !important;
}

#seen-print-root * { color: #000000 !important; }

/*
 * توسيط الفاتورة على الورقة.
 *
 * قوالب الفواتير تستخدم mx-auto للتوسيط، لكن قواعد الطباعة داخلها كانت
 * تُصفّر الهوامش (margin: 0) — وفي مستند اتجاهه RTL يعني ذلك أن أي عنصر
 * أقل عرضاً من الورقة يلتصق بالحافة **اليمنى** بدل أن يكون في الوسط.
 * هنا نُعيد الهوامش التلقائية بقوة، ونمنع القوالب الحرارية من فرض عرض
 * ثابت (80mm) أوسع من منطقة المحتوى الفعلية فيفيض المحتوى إلى جانب واحد.
 */
#seen-print-root > *,
#simplified-invoice-container,
#standard-tax-invoice-container {
  margin-left: auto !important;
  margin-right: auto !important;
  float: none !important;
}

#simplified-invoice-container {
  width: 100% !important;
  max-width: 100% !important;
  padding: 1.5mm 2.5mm !important;
  box-sizing: border-box !important;
  height: auto !important;
  min-height: 0 !important;
}

#standard-tax-invoice-container {
  width: 100% !important;
  max-width: 100% !important;
  padding: 4mm 6mm !important;
  box-sizing: border-box !important;
  height: auto !important;
  min-height: 0 !important;
}

/*
 * شبكة أمان لتوحيد الشكل:
 *  • min-height: 0 — قوالب A4 تستخدم min-h-[297mm] لعرض الشاشة، وهو مع
 *    هوامش @page يتجاوز ارتفاع منطقة الطباعة فتخرج ورقة ثانية فارغة.
 *  • max-width: 100% — قوالب A4 تستخدم w-[210mm]، وهو أعرض من منطقة
 *    الطباعة (194mm) فيُقتطع جانب الفاتورة أو يُصغّرها المتصفح.
 */
#seen-print-root * {
  min-height: 0 !important;
  max-width: 100% !important;
}

/* لا فراغ زائد في أول وآخر الفاتورة */
#seen-print-root > *:first-child { margin-top: 0 !important; padding-top: 0 !important; }
#seen-print-root > *:last-child { margin-bottom: 0 !important; padding-bottom: 1mm !important; }

img, svg { max-width: 100% !important; height: auto !important; }
table { width: 100% !important; border-collapse: collapse !important; }
th, td { padding: 1px 2px !important; }

/* لا نطبع عناصر التحكم */
#seen-print-root button,
#seen-print-root [role="button"],
#seen-print-root .no-print,
#seen-print-root [data-no-print] { display: none !important; }

${
  geo.thermal
    ? `#seen-print-root, #seen-print-root * { font-weight: 600 !important; box-sizing: border-box !important; }
       #seen-print-root h1 { font-size: 9.5pt !important; line-height: 1.2 !important; }
       #seen-print-root h2 { font-size: 9pt !important; line-height: 1.2 !important; }
       #seen-print-root h3 { font-size: 7pt !important; line-height: 1.2 !important; }
       /*
        * zoom (وليس font-size) لأن القالب يضبط أحجام خطوطه الداخلية بوحدات
        * px ثابتة (text-[9px] وغيرها) على كل عنصر على حدة — تجاوز كل واحدة
        * بمفردها هش وناقص. zoom يكبّر كل شيء معاً (خط + حشو + تباعد) بنفس
        * النسبة دفعة واحدة، ويتجاوز zoom:100% الافتراضي الذي يضبطه القالب
        * نفسه لأن !important هنا خارجي بينما ذاك تنسيق مضمّن غير !important.
        */
       #simplified-invoice-container { zoom: 125% !important; padding: 0.5mm 1mm !important; }
       /* الفواصل الرمادية الفاتحة (border-slate-200/300 وغيرها) تختفي تقريباً
          عند تحويل الفاتورة لصورة أحادية اللون (أبيض/أسود) للطباعة الحرارية
          — نجعلها أسود صريحاً هنا فقط، بلا أثر على شكلها الشاشي العادي. */
       #seen-print-root [class*="border-"] { border-color: #000000 !important; }`
    : ''
}`;
};

/**
 * بناء مستند HTML كامل ومستقل للطباعة.
 *
 * كل الأبعاد مُثبّتة بالمليمتر حتى تخرج الفاتورة بنفس الشكل تماماً على
 * ويندوز والأندرويد والتابلت. لا يوجد أي عرض يعتمد على حجم الشاشة.
 */
const buildPrintDocument = (bodyHtml: string, options: PrintOptions): string => {
  const paperSize = options.paperSize || '80mm';
  const { css, links } = collectAppCss();

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>${(options.title || i18n.t('printing.document_title_invoice')).replace(/[<>&"]/g, '')}</title>
${links.map((h) => `<link rel="stylesheet" href="${h}">`).join('\n')}
<style>
/* ===== تنسيقات التطبيق المنسوخة ===== */
${css}
</style>
<style>
/* ===== تجاوزات خاصة بمستند الطباعة (تأتي بعد تنسيقات التطبيق) ===== */
${buildPrintCss(paperSize)}
</style>
</head>
<body>
<div id="seen-print-root" class="printable-area" dir="rtl">
${bodyHtml}
</div>
</body>
</html>`;
};

/**
 * انتظار جاهزية مستند الطباعة: الصور + الخطوط + إطارين للرسم.
 *
 * المهل هنا مقصودة أن تكون قصيرة: الهدف أن يظهر مربع حوار الطباعة فوراً
 * تقريباً. الصور المحلية والـ QR تكون جاهزة في أجزاء من الثانية، ولا يصح
 * تعليق الكاشير ثوانٍ في انتظار صورة خارجية بطيئة.
 */
const waitForDocumentReady = async (doc: Document, win: Window): Promise<void> => {
  const imgs = Array.from(doc.images || []);
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) return resolve();
          let settled = false;
          const done = () => {
            if (!settled) {
              settled = true;
              resolve();
            }
          };
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 1500);
        })
    )
  );

  try {
    const fonts = (doc as any).fonts;
    if (fonts?.ready) {
      await Promise.race([fonts.ready, new Promise((r) => setTimeout(r, 700))]);
    }
  } catch {
    /* تجاهل */
  }

  await new Promise<void>((resolve) => {
    const raf = win.requestAnimationFrame?.bind(win) || ((cb: any) => setTimeout(cb, 16));
    raf(() => raf(() => resolve()));
  });
};

/** إطلاق أمر الطباعة للنافذة دون تعطيل واجهة المستخدم أو حجز الـ Promise. */
const triggerPrintAndWait = async (win: Window): Promise<void> => {
  return new Promise<void>((resolve) => {
    try {
      win.focus();
    } catch {
      /* تجاهل */
    }

    // إطلاق أمر الطباعة بشكل غير متزامن لتجنب إيقاف تنفيذ جافاسكربت وتجميد الواجهة
    setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch (e) {
        console.warn('[printManager] تعذر استدعاء win.print():', e);
      }
    }, 50);

    // حسم الوعد فوراً حتى تعود الواجهة وتظهر الرسالة وتتوقف عجلة الدوران
    setTimeout(() => resolve(), 150);
  });
};

/* ================================================================
   2) الطباعة المباشرة (ESC/POS) على جهاز مربوط
   ================================================================ */

export interface ActivePrinterConfig {
  id: string;
  transport:
    | 'usb'
    | 'serial'
    | 'bluetooth'
    | 'network'
    | 'agent'
    | 'relay'
    | 'system';
  size: PrintPaperSize;
  ipAddress?: string;
  port?: string;
  baudRate?: number;
  /** اسم الطابعة في نظام التشغيل — لنوع النقل 'agent' و 'relay' */
  printerName?: string;
}

/** أنواع النقل التي تدعم الإرسال المباشر بأوامر ESC/POS (طباعة صامتة). */
export const RAW_TRANSPORTS = ['usb', 'serial', 'bluetooth', 'network', 'agent', 'relay'];

/* ----------------------------------------------------------------
   تفضيل الطباعة الصامتة + قاطع الدائرة (Circuit Breaker)
   ----------------------------------------------------------------
   الطباعة الصامتة كانت مُلغاة سابقاً لسببين مذكورين في ترويسة الملف:
   بطء انتظار فشل المحاولات، واختلاف شكل الفاتورة. نعيدها الآن مع
   ثلاث ضمانات تعالج السببين:

     1) لا تُجرَّب إطلاقاً إن لم تكن هناك طابعة مربوطة فعلياً
        (النوع 'system' = طابعة النظام → مربع الحوار مباشرةً بلا تأخير).
     2) مهلة قصوى صريحة، فلا تتعلّق شاشة الكاشير أبداً.
     3) قاطع دائرة: بعد فشلين متتاليين نتوقف عن المحاولة لبقية الجلسة
        ونذهب لمربع الحوار فوراً — فلا يدفع الكاشير ثمن الانتظار
        في كل فاتورة عندما تكون الطابعة غير متاحة.
*/

const SILENT_PREF_KEY = 'pos_silent_print';
/*
 * 14 ثانية: مسار الوسيط المقترن ينتظر تأكيداً حقيقياً من جهاز الكاشير عبر
 * long-poll، وقد يستغرق عدة ثوانٍ على شبكة بطيئة. مهلة قصيرة (6 ثوانٍ) كانت
 * تنقضي قبل وصول التأكيد فتبدو الطباعة فاشلة وهي ناجحة.
 */
export const SILENT_TIMEOUT_MS = 14000;
export const SILENT_MAX_CONSECUTIVE_FAILURES = 2;

let silentFailureStreak = 0;

/**
 * رمز إلغاء لمهمة الطباعة الصامتة.
 *
 * التمييز بين الحقلين حرج، وأي خلط بينهما يُنتج أحد عيبين خطيرين:
 *
 *  • `dispatched` = البايتات **قد تكون** وصلت الطابعة فعلاً: إما نجح الإرسال،
 *    أو فشل بعد تسليم المهمة للوسيط. في هذه الحالة فقط يُمنع فتح مربع حوار
 *    الطباعة، لأن فتحه يعني إيصالاً مكرراً.
 *    ⚠️ لا يُرفع قبل الإرسال: فشل فوري (جهاز غير موصول، عنوان خاطئ، RawBT
 *    على غير أندرويد) لم يُخرج ورقاً، ويجب أن يفتح مربع الحوار وإلا فُقدت
 *    الفاتورة تماماً.
 *
 *  • `inFlight` = عدد نداءات الإرسال التي لم تُحسم بعد. عند انقضاء المهلة
 *    ووجود نداء معلّق، نُعامله كـ dispatched: قد ينجح بعد لحظات.
 */
export interface SilentPrintToken {
  aborted: boolean;
  dispatched: boolean;
  inFlight: number;
}

/**
 * هل الطباعة الصامتة مفعّلة؟
 * نقوم بفحص ما إذا كان المستخدم قد قام بربط طابعة نشطة (غير طابعة النظام)
 * ونفعلها افتراضياً طالما هناك طابعة حقيقية مرتبطة، إلا إذا عُطّلت صراحة.
 */
export const isSilentPrintEnabled = (): boolean => {
  try {
    const val = localStorage.getItem(SILENT_PREF_KEY);
    if (val === 'false') return false;
    
    // إذا كانت القيمة لم تُحدد بعد، أو حُددت true، نفعّلها افتراضياً طالما هناك طابعة نشطة حقيقية
    const cfg = getActivePrinterConfig();
    return !!cfg && RAW_TRANSPORTS.includes(cfg.transport);
  } catch {
    return false;
  }
};

/** تفعيل/تعطيل الطباعة الصامتة (من صفحة إعدادات الطابعة). */
export const setSilentPrintEnabled = (enabled: boolean): void => {
  try {
    localStorage.setItem(SILENT_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    /* تجاهل */
  }
  resetSilentPrintCircuit();
};

/**
 * إعادة تفعيل المحاولات الصامتة بعد أن أوقفها قاطع الدائرة.
 * تُستدعى عند تغيير الطابعة أو إقران الوسيط أو نجاح اختبار الطباعة.
 */
export const resetSilentPrintCircuit = (): void => {
  silentFailureStreak = 0;
};

/** هل أوقف قاطع الدائرة الطباعة الصامتة في هذه الجلسة؟ */
export const isSilentPrintCircuitOpen = (): boolean =>
  silentFailureStreak >= SILENT_MAX_CONSECUTIVE_FAILURES;

/** تنفيذ وعد بمهلة قصوى — يمنع تعليق شاشة الكاشير على مسار بطيء. */
export const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(i18n.t('printing.errors.timeout_exceeded', { label, ms }))), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });

/** قراءة الطابعة النشطة من التخزين المحلي. */
export const getActivePrinterConfig = (): ActivePrinterConfig | null => {
  try {
    const id = localStorage.getItem('active_printer_id');
    const transport = localStorage.getItem('active_printer_type') as ActivePrinterConfig['transport'] | null;
    if (!id || !transport) return null;

    const size = (localStorage.getItem('active_printer_size') as PrintPaperSize) || '80mm';
    let ipAddress: string | undefined;
    let port: string | undefined;
    let baudRate: number | undefined;
    let printerName: string | undefined;

    try {
      const list = JSON.parse(localStorage.getItem('linked_printers') || '[]');
      const found = Array.isArray(list) ? list.find((p: any) => p.id === id) : null;
      if (found) {
        ipAddress = found.ipAddress;
        port = found.port;
        baudRate = found.baudRate;
        printerName = found.printerName || found.name;
      }
    } catch {
      /* تجاهل */
    }

    return { id, transport, size, ipAddress, port, baudRate, printerName };
  } catch {
    return null;
  }
};

/** حجم الورق المضبوط للطابعة الافتراضية (يُستخدم كقيمة افتراضية في كل مكان). */
/**
 * The paper for a receipt (not a B2B invoice, which callers keep on A4):
 * the printer's own setting when set, else the shop's invoice layout
 * (seen-invoice-layout-settings-task.md 2.3 -- paperSizeFromLayout), else
 * `fallback`.
 */
export const getConfiguredPaperSize = (fallback: PrintPaperSize = '80mm'): PrintPaperSize => {
  let printerSize: string | null = null;
  try {
    printerSize = localStorage.getItem('active_printer_size');
  } catch { /* no storage */ }
  const layoutSize = getInvoiceLayout().printSize;
  const chosen = paperSizeFromLayout({ isB2B: false, printerSize, layoutSize });
  // No printer setting and the layout left at its default: the caller's fallback.
  if (!printerSize && layoutSize === 'thermal80' && fallback !== '80mm') return fallback;
  return chosen as PrintPaperSize;
};

/**
 * تحويل عنصر HTML إلى صورة نقطية بعرض الطابعة الحرارية.
 * يتم العمل على نسخة معزولة خارج الشاشة — لا نلمس DOM الحقيقي لـ React.
 *
 * ⚠️ `pixelWidth` هنا هو عرض **نقاط الطباعة** الفعلي (عادة 203dpi)، وليس
 * عرض تخطيط CSS. كان الكود القديم يُخطِّط المحتوى مباشرة داخل صندوق بعرض
 * `pixelWidth` بكسل CSS (96dpi) — أي أوسع بنحو الضعف من العرض الفعلي
 * (576px CSS ≈ 152مم، بينما 576 نقطة عند 203dpi ≈ 72مم فقط). النتيجة:
 * الخط والحشو المضبوطان لعرض 80مم يُخطَّطان داخل مساحة أعرض بكثير فيبدوان
 * صغيرين، ثم تُنقَل تلك الصورة (بمحتواها الصغير المُحاط بفراغ) حرفياً نقطة
 * بنقطة إلى الطابعة — فتخرج الفاتورة مضغوطة وصغيرة جداً.
 *
 * الإصلاح: نُخطِّط المحتوى بعرض CSS الصحيح لعرض الورق (نفس عرض مسار مربع
 * الحوار تماماً، `layoutPxFor`) حتى تُطبَّق نفس النسب المضبوطة أصلاً، ثم
 * نُكبِّر الصورة الناتجة إلى عرض نقاط الطباعة الفعلي عبر Canvas — فيخرج
 * الشكل مطابقاً لما يظهر في المعاينة وفي مربع الحوار، بلا أي فراغ زائد.
 */
export const rasterizeElement = async (
  element: HTMLElement,
  pixelWidth: number,
  paperSize: PrintPaperSize = '80mm'
): Promise<HTMLCanvasElement> => {
  const { toCanvas } = await import('html-to-image');

  const layoutPx = layoutPxFor(getPaperGeometry(paperSize));

  const holder = document.createElement('div');
  holder.setAttribute('data-seen-print-holder', 'true');
  holder.style.cssText = [
    'position:fixed',
    'left:-20000px',
    'top:0',
    `width:${layoutPx}px`,
    'padding:0',
    'margin:0',
    'background:#ffffff',
    'color:#000000',
    'z-index:-1',
    'opacity:1',
    'visibility:visible',
    'display:block',
    'pointer-events:none',
    'overflow:visible',
  ].join(';');

  /*
   * نُطبّق **نفس** تجاوزات CSS التي يطبّقها مسار مربع الحوار (buildPrintCss)
   * بنفس التركيب (#seen-print-root يحتوي العنصر الأصلي بمعرّفه الأصلي مثل
   * #pos-invoice-print-area) — بدونها كانت نسخة الطباعة الصامتة تحتفظ بحشو
   * ومقاسات المعاينة الشاشية (p-4 / md:p-8 وغيرها) بدل حشو الطباعة الفعلي،
   * فتخرج بهوامش كبيرة غير مقصودة.
   */
  const styleEl = document.createElement('style');
  styleEl.textContent = buildPrintCss(paperSize);
  holder.appendChild(styleEl);

  const root = document.createElement('div');
  root.id = 'seen-print-root';
  root.className = 'printable-area';
  root.dir = 'rtl';

  const clone = buildPrintableClone(element);
  root.appendChild(clone);
  holder.appendChild(root);
  document.body.appendChild(holder);

  try {
    await waitForDocumentReady(document, window);

    const layoutHeight = Math.max(holder.scrollHeight, root.scrollHeight);
    if (layoutHeight < 4) throw new Error(i18n.t('printing.errors.empty_invoice_content'));

    const rendered = await toCanvas(root, {
      backgroundColor: '#ffffff',
      pixelRatio: 1,
      width: layoutPx,
      canvasWidth: layoutPx,
      height: layoutHeight,
      canvasHeight: layoutHeight,
    });

    if (rendered.width === pixelWidth) return rendered;

    // تكبير من عرض تخطيط CSS إلى عرض نقاط الطابعة الفعلي.
    const scaled = document.createElement('canvas');
    scaled.width = pixelWidth;
    scaled.height = Math.max(1, Math.round((rendered.height * pixelWidth) / rendered.width));
    const ctx = scaled.getContext('2d');
    if (!ctx) return rendered;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, scaled.width, scaled.height);
    ctx.drawImage(rendered, 0, 0, rendered.width, rendered.height, 0, 0, scaled.width, scaled.height);
    return scaled;
  } finally {
    holder.remove();
  }
};

/**
 * بناء ترتيب المحاولات للطباعة الصامتة.
 *
 * الطابعة المختارة أولاً دائماً، ثم مسارات احتياطية **متوافقة مع الجهاز
 * الحالي** فقط. الفكرة أن نظام سين يُستخدم من ويندوز ومن أندرويد على نفس
 * الحساب، ولا يصح أن تتوقف الطباعة لمجرد أن الطابعة المحفوظة تخص الجهاز
 * الآخر.
 *
 * مثال: كاشير حفظ طابعة USB من جهاز ويندوز، ثم فتح النظام من تابلت أندرويد.
 * بدون هذا الترتيب ستفشل الطباعة نهائياً. مع الترتيب: يُجرَّب الوسيط
 * المقترن، فتُطبع الفاتورة على طابعة المتجر نفسها.
 */
/**
 * اسم طابعة نظام التشغيل الصالح للاستخدام مع الوسيط.
 *
 * ⚠️ نقطة دقيقة: لا يصح استخدام `cfg.printerName` لهذا الغرض، لأن
 * `getActivePrinterConfig` تحسبه بـ `found.printerName || found.name`. طابعات
 * USB/بلوتوث/تسلسلي ليس لها `printerName`، فيصبح الاسم هو عنوان الجهاز في
 * المتصفح — مثل "طابعة USB 0416:5011" — وهذا اسم لا وجود له في سبولر
 * ويندوز، فتفشل المهمة. نقرأ الاسم من سجل طابعة نوعها 'relay' فقط، لأن
 * اسمها مأخوذ أصلاً من قائمة طابعات نظام التشغيل.
 */
export const getRelayPrinterName = (cfg: ActivePrinterConfig): string | null => {
  if (cfg.transport === 'relay' && cfg.printerName) return cfg.printerName;

  try {
    const list = JSON.parse(localStorage.getItem('linked_printers') || '[]');
    if (!Array.isArray(list)) return null;
    const entry = list.find((p: any) => p?.type === 'relay' && (p.printerName || p.name));
    return entry ? String(entry.printerName || entry.name) : null;
  } catch {
    return null;
  }
};

export const buildTransportChain = async (
  cfg: ActivePrinterConfig
): Promise<{ chain: ActivePrinterConfig['transport'][]; relayPrinterName: string | null }> => {
  const chain: ActivePrinterConfig['transport'][] = [];
  const push = (t: ActivePrinterConfig['transport']) => {
    if (!chain.includes(t) && RAW_TRANSPORTS.includes(t)) chain.push(t);
  };

  // 1) ما اختاره المستخدم
  push(cfg.transport);

  const platform = await import('./printAndroid');
  const relay = await import('./printRelayClient');

  // 2) الوسيط المقترن — يعمل من أي جهاز، وهو الأكثر موثوقية.
  //    نشترط وجود اسم طابعة حقيقي في نظام التشغيل، لا مجرد عنوان جهاز.
  const relayPrinterName = getRelayPrinterName(cfg);
  if (relay.isRelayPaired() && relayPrinterName) push('relay');

  // 3) طابعة شبكة إن كان عنوانها محفوظاً
  if (cfg.ipAddress) push('network');

  /*
   * لا نضيف 'agent' (الوسيط المحلي على 127.0.0.1) تلقائياً. الوسيط الحالي
   * لم يعد يفتح خادماً محلياً إطلاقاً، فمحاولته تعني انتظار مهلة 2.5 ثانية
   * ثم الفشل — تأخير محسوس في كل فاتورة بلا أي فائدة. يبقى متاحاً فقط إن
   * اختاره المستخدم صراحةً (يدخل عبر push(cfg.transport) أعلاه).
   */

  return { chain, relayPrinterName };
};

/**
 * الطباعة الصامتة: إرسال الفاتورة كصورة نقطية ESC/POS مباشرةً إلى الطابعة
 * بلا أي مربع حوار.
 *
 * تُرجع `null` عندما لا ينطبق المسار الصامت (لا طابعة مربوطة، أو نوع نقل
 * لا يدعم ESC/POS، أو ورق عادي A4/A5) — وعندها يتولّى المتصل فتح مربع
 * حوار الطباعة. تُرجع `{ ok: false }` عندما ينطبق المسار لكنه فشل.
 *
 * لا تُستدعَ مباشرةً من المكوّنات: استخدم `printElementDetailed` فهو يجرّب
 * هذا المسار أولاً ثم يرجع لمربع الحوار تلقائياً.
 */
export const printElementViaRawDevice = async (
  elementId: string,
  options: PrintOptions = {},
  token?: SilentPrintToken
): Promise<PrintResult | null> => {
  const cfg = getActivePrinterConfig();
  if (!cfg) return null;
  if (!RAW_TRANSPORTS.includes(cfg.transport)) return null;

  const element = await waitForElement(elementId);
  if (!element) return null;

  const paperSize = options.paperSize || cfg.size || '80mm';

  // أوامر ESC/POS مخصّصة للطابعات الحرارية فقط.
  // الورق العادي (A4/A5) يجب أن يمر عبر مربع حوار الطباعة / تعريف النظام.
  if (!isThermal(paperSize)) return null;

  const pixelWidth = DOT_WIDTH[paperSize] || 576;
  const copies = Math.max(1, options.copies || 1);

  // الرسم النقطي مرة واحدة فقط — هو أثقل خطوة، ونُعيد استخدامه في كل المحاولات
  let bytes: Uint8Array;
  let discovery: typeof import('./printerDiscovery');

  try {
    discovery = await import('./printerDiscovery');
    const canvas = await rasterizeElement(element, pixelWidth, paperSize);
    bytes = discovery.canvasToEscPosRaster(canvas);
  } catch (e: any) {
    console.warn('[printManager] فشل تحويل الفاتورة إلى صورة للطباعة:', e);
    return {
      ...failed('PRN-04'),
      method: 'none',
      message: shownPrintMessage(e, i18n.t('printing.errors.prepare_direct_failed')),
      error: String(e?.message || e),
    };
  }

  const { chain, relayPrinterName } = await buildTransportChain(cfg);
  const failures: string[] = [];
  // The first failure, as the person sees it (the path they chose comes first).
  let firstShown: { message: string; code: PrintErrorCode } | null = null;

  for (const transport of chain) {
    // انقضت مهلة المتصل → لا نبدأ مساراً جديداً (يمنع إيصالاً مكرراً)
    if (token?.aborted) {
      return {
        ...failed('PRN-05'),
        method: 'none',
        message: i18n.t('printing.errors.silent_cancelled_timeout'),
        error: failures.join(' | ') || 'aborted',
      };
    }

    // كل هذه المسارات تتولى تكرار النسخ داخلياً في نداء واحد
    const handlesCopies = transport === 'relay' || transport === 'network';

    const conn = {
      ipAddress: cfg.ipAddress,
      port: cfg.port,
      baudRate: cfg.baudRate,
      // مسار الوسيط يحتاج اسم طابعة حقيقياً في نظام التشغيل
      printerName: transport === 'relay' ? relayPrinterName || cfg.printerName : cfg.printerName,
      copies: handlesCopies ? copies : 1,
      docName: options.title || 'SEEN POS Receipt',
    };

    /*
     * كل إرسال يمر من هنا حتى نعرف بدقة هل خرج ورق أم لا:
     *   • نجاح            → dispatched = true
     *   • فشل بعد التسليم  → الخطأ يحمل e.dispatched (مسار الوسيط) → true
     *   • فشل فوري        → لا يُلمس dispatched، فيبقى مربع الحوار متاحاً
     */
    const send = async (payload: Uint8Array) => {
      if (token) token.inFlight += 1;
      try {
        await discovery.sendRawToPrinter(cfg.id, transport, payload, conn);
        if (token) token.dispatched = true;
      } catch (e: any) {
        if (token && e?.dispatched) token.dispatched = true;
        throw e;
      } finally {
        if (token) token.inFlight -= 1;
      }
    };

    try {
      if (handlesCopies) {
        await send(bytes);
      } else {
        for (let i = 0; i < copies; i++) {
          if (token?.aborted) break;
          await send(bytes);
        }
      }

      if (options.openCashDrawer) {
        try {
          await discovery.sendRawToPrinter(cfg.id, transport, discovery.openCashDrawerCommand(), {
            ...conn,
            copies: 1,
          });
        } catch {
          /* درج النقود اختياري — لا نُفشل الطباعة بسببه */
        }
      }

      if (failures.length) {
        console.info(`[printManager] نجحت الطباعة عبر "${transport}" بعد فشل: ${failures.join(' | ')}`);
      }

      return {
        ok: true,
        method: `raw-${transport}` as PrintMethod,
        message:
          transport === 'relay'
            ? i18n.t('printing.sent_via_relay')
            : i18n.t('printing.sent_direct'),
      };
    } catch (e: any) {
      const msg = e?.message || String(e);
      failures.push(`${transport}: ${msg}`);
      firstShown ??= {
        message: shownPrintMessage(e, i18n.t('printing.errors.direct_failed_opening_dialog')),
        code: e instanceof PrintError && e.code !== 'PRN-00' ? e.code : printCodeForTransport(transport),
      };
      console.warn(`[printManager] فشل المسار "${transport}":`, msg);
    }
  }

  // فشلت كل المسارات الصامتة → نُرجع أوضح رسالة (الأولى = مسار المستخدم المختار)
  return {
    ...failed(firstShown?.code ?? printCodeForTransport(cfg.transport)),
    method: `raw-${cfg.transport}` as PrintMethod,
    message: firstShown?.message ?? i18n.t('printing.errors.direct_failed_opening_dialog'),
    error: failures.join(' | '),
  };
};

/* ================================================================
   3) الطباعة عبر مربع حوار المتصفح
   ================================================================ */

const printViaIframe = async (html: string, layoutPx: number): Promise<PrintResult> => {
  // إزالة أي إطار طباعة سابق (إعادة استخدام الإطار القديم كانت تسبب صفحات فارغة)
  document.querySelectorAll('iframe[data-seen-print="1"]').forEach((n) => n.remove());

  const iframe = document.createElement('iframe');
  iframe.setAttribute('data-seen-print', '1');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.setAttribute('title', i18n.t('printing.print_document'));
  /*
   * مهم: أبعاد حقيقية وبدون visibility:hidden — وإلا يطبع المتصفح صفحة فارغة.
   *
   * الأهم: عرض الإطار يساوي عرض منطقة الطباعة بالبكسل (وليس 260mm ثابتة
   * كما كان). بهذا يكون "منفذ العرض" داخل الإطار مطابقاً لعرض الورقة على
   * كل الأجهزة، فلا يعيد كروم أندرويد تخطيط الفاتورة بعرض شاشة التابلت
   * ثم يضغطها — وهو سبب خروجها صغيرة ومختلفة الشكل.
   */
  iframe.style.cssText = [
    'position:fixed',
    'left:-20000px',
    'top:0',
    'width:100%',
    'height:100vh',
    'border:0',
    'padding:0',
    'margin:0',
    'background:#ffffff',
    'z-index:-1',
  ].join(';');

  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      try {
        iframe.remove();
      } catch {
        /* تجاهل */
      }
    }, 60000);
  };

  try {
    const loaded = new Promise<void>((resolve) => {
      iframe.addEventListener('load', () => resolve(), { once: true });
      setTimeout(() => resolve(), 6000);
    });

    // srcdoc أكثر موثوقية من document.write ويطلق حدث load بشكل صحيح
    let usedSrcdoc = true;
    try {
      iframe.srcdoc = html;
    } catch {
      usedSrcdoc = false;
    }
    if (usedSrcdoc) await loaded;

    let doc: Document | null = iframe.contentDocument || iframe.contentWindow?.document || null;

    // مسار بديل إذا لم يعمل srcdoc
    if (!doc || !doc.body || doc.body.innerHTML.trim().length === 0) {
      doc = iframe.contentWindow?.document || iframe.contentDocument || null;
      if (doc) {
        doc.open();
        doc.write(html);
        doc.close();
        await new Promise((r) => setTimeout(r, 300));
      }
    }

    const win = iframe.contentWindow;
    if (!doc || !win) throw new Error(i18n.t('printing.errors.iframe_document_failed'));

    await waitForDocumentReady(doc, win);

    const root = doc.getElementById('seen-print-root');
    const hasContent =
      !!root &&
      (root.scrollHeight > 4 || (root.textContent || '').trim().length > 0 || doc.images.length > 0);

    if (!hasContent) {
      throw new Error(i18n.t('printing.errors.empty_print_document'));
    }

    await triggerPrintAndWait(win);
    cleanup();

    return { ok: true, method: 'dialog-iframe', message: i18n.t('printing.sent_to_dialog') };
  } catch (e: any) {
    cleanup();
    console.warn('[printManager] فشل مسار الإطار المضمن:', e);
    return {
      ...failed('PRN-06'),
      method: 'dialog-iframe',
      message: shownPrintMessage(e, i18n.t('printing.errors.iframe_path_failed')),
      error: String(e?.message || e),
    };
  }
};

const printViaPopup = async (html: string, layoutPx: number): Promise<PrintResult> => {
  let win: Window | null = null;
  try {
    const w = Math.min(Math.max(layoutPx + 40, 380), 900);
    win = window.open('', '_blank', `width=${w},height=760,top=80,left=80`);
  } catch {
    win = null;
  }

  if (!win) {
    return {
      ...failed('PRN-03'),
      method: 'dialog-popup',
      message: i18n.t('printing.errors.popup_blocked'),
    };
  }

  const autoClose = () => {
    try {
      if (win && !win.closed) {
        win.close();
      }
    } catch {
      /* تجاهل */
    }
  };

  try {
    win.document.open();
    win.document.write(html);
    win.document.close();

    await waitForDocumentReady(win.document, win);

    try {
      win.addEventListener('afterprint', autoClose, { once: true });
      win.onafterprint = autoClose;
    } catch {
      /* تجاهل */
    }

    await triggerPrintAndWait(win);

    autoClose();
    setTimeout(autoClose, 100);

    return { ok: true, method: 'dialog-popup', message: i18n.t('printing.sent_to_dialog_window_closed') };
  } catch (e: any) {
    autoClose();
    return {
      ...failed('PRN-06'),
      method: 'dialog-popup',
      message: shownPrintMessage(e, i18n.t('printing.errors.popup_path_failed')),
      error: String(e?.message || e),
    };
  }
};

/** طباعة سلسلة HTML خام (متوافق مع التوقيع القديم: يرجع boolean). */
export const printHtmlContent = async (
  htmlContent: string,
  options: PrintOptions = {}
): Promise<boolean> => {
  const res = await printHtmlContentDetailed(htmlContent, options);
  return res.ok;
};

export const printHtmlContentDetailed = async (
  htmlContent: string,
  options: PrintOptions = {}
): Promise<PrintResult> => {
  const geo = getPaperGeometry(options.paperSize || '80mm');
  const layoutPx = layoutPxFor(geo);
  const doc = buildPrintDocument(htmlContent, options);

  const viaIframe = await printViaIframe(doc, layoutPx);
  if (viaIframe.ok) return viaIframe;

  const viaPopup = await printViaPopup(doc, layoutPx);
  if (viaPopup.ok) return viaPopup;

  // الملاذ الأخير: طباعة النافذة الحالية (تعتمد على قواعد @media print في index.css)
  try {
    window.print();
    return { ok: true, method: 'dialog-window', message: i18n.t('printing.used_window_print_fallback') };
  } catch (e: any) {
    return {
      ...failed('PRN-06'),
      method: 'none',
      message: i18n.t('printing.errors.all_paths_failed'),
      error: String(e?.message || e),
    };
  }
};

/* ================================================================
   4) الواجهة العامة
   ================================================================ */

/**
 * محاولة الطباعة الصامتة قبل اللجوء لمربع الحوار.
 *
 * قيمة الإرجاع تعني:
 *   • `null`        → المسار الصامت لا ينطبق أو فشل قبل تسليم أي بايت.
 *                     آمن أن يفتح المتصل مربع حوار الطباعة.
 *   • `PrintResult` → المهمة تُعتبر مُنجَزة (نجاحاً أو فشلاً)، ولا يجوز
 *                     فتح مربع الحوار بعدها لأن ذلك قد يطبع إيصالاً مكرراً.
 *
 * كل الحالات التي قد تُبطئ الكاشير مقطوعة في الأعلى قبل أي عمل فعلي.
 */
export const attemptSilentPrint = async (
  elementId: string,
  options: PrintOptions
): Promise<PrintResult | null> => {
  // المتصل طلب صراحةً مربع الحوار (اختبار الطباعة في الإعدادات مثلاً)
  if (options.skipRawDevice) return null;
  if (!isSilentPrintEnabled()) return null;

  // فشل مرتين متتاليتين في هذه الجلسة → لا نُضيّع وقت الكاشير مرة أخرى
  if (isSilentPrintCircuitOpen()) return null;

  const cfg = getActivePrinterConfig();
  if (!cfg || !RAW_TRANSPORTS.includes(cfg.transport)) return null;

  // ESC/POS للطابعات الحرارية فقط. الورق العادي يحتاج وضع kiosk أو مربع الحوار.
  const paperSize = options.paperSize || cfg.size || '80mm';
  if (!isThermal(paperSize)) return null;

  const token: SilentPrintToken = { aborted: false, dispatched: false, inFlight: 0 };

  try {
    const res = await withTimeout(
      printElementViaRawDevice(elementId, { ...options, paperSize }, token),
      SILENT_TIMEOUT_MS,
      i18n.t('printing.silent_printing')
    );

    if (res?.ok) {
      silentFailureStreak = 0;
      return res;
    }

    /*
     * `null` = المسار الصامت غير منطبق أصلاً (لا عنصر، أو ورق عادي) وليس فشلاً.
     * احتسابه كفشل كان يفتح قاطع الدائرة بعد حالتين فيُعطّل الطباعة الصامتة
     * لبقية الجلسة بلا أي عطل حقيقي.
     */
    if (!res) return null;

    silentFailureStreak += 1;
    console.warn(
      `[printManager] فشلت الطباعة الصامتة (${silentFailureStreak}/${SILENT_MAX_CONSECUTIVE_FAILURES}): ${
        res.message || 'سبب غير معروف'
      }`
    );

    /*
     * فشل بعد تسليم البايتات فعلاً: قد تكون الفاتورة خرجت. لا نفتح مربع
     * الحوار — نُبلّغ المستخدم ليتحقق بنفسه بدل طباعة إيصال ثانٍ.
     */
    if (token.dispatched) {
      return {
        ...failed('PRN-05'),
        method: res.method || 'none',
        message: i18n.t('printing.errors.sent_without_confirmation'),
        error: res.error,
      };
    }

    return null;
  } catch (e: any) {
    // انقضت المهلة — نُلغي المسار الصامت حتى لا يُرسل بعد فتح مربع الحوار
    token.aborted = true;
    silentFailureStreak += 1;

    console.warn(
      `[printManager] تعذرت الطباعة الصامتة (${silentFailureStreak}/${SILENT_MAX_CONSECUTIVE_FAILURES}):`,
      e?.message || e
    );

    // نداء إرسال ما زال معلّقاً → قد ينجح بعد لحظات، فلا نطبع نسخة ثانية
    if (token.dispatched || token.inFlight > 0) {
      return {
        ...failed('PRN-05'),
        method: 'none',
        message: i18n.t('printing.errors.timed_out_without_confirmation'),
        error: String(e?.message || e),
      };
    }

    return null;
  }
};

/**
 * الطباعة الكاملة لعنصر — نقطة الدخول الوحيدة لكل الفواتير.
 *
 * التدفق:
 *   1) طباعة صامتة مباشرة (ESC/POS) إن كانت هناك طابعة حرارية مربوطة.
 *      لا تظهر أي نافذة إطلاقاً وتخرج الفاتورة فوراً.
 *   2) وإلا (أو إن فشلت) → مربع حوار الطباعة كما كان تماماً.
 *
 * ملاحظة للورق العادي A4/A5: أوامر ESC/POS لا تنطبق عليه، فالطباعة بلا
 * نافذة هناك تتحقق بتشغيل المتصفح بوضع `--kiosk-printing`
 * (انظر مجلد `kiosk-print/` في جذر المشروع). في ذلك الوضع يصبح مربع
 * الحوار نفسه صامتاً بلا أي تغيير في الكود.
 *
 * `skipRawDevice: true` يفرض مربع الحوار ويتخطى المسار الصامت.
 */
export const printElementDetailed = async (
  elementId: string,
  options: PrintOptions = {}
): Promise<PrintResult> => {
  const element = await waitForElement(elementId);
  if (!element) {
    console.warn(`[printManager] العنصر #${elementId} غير موجود. سيتم استخدام طباعة النافذة.`);
    try {
      window.print();
      return { ok: true, method: 'dialog-window', message: i18n.t('printing.window_printed') };
    } catch (e: any) {
      return {
        ...failed('PRN-04'),
        method: 'none',
        message: i18n.t('printing.errors.invoice_content_not_found', { elementId }),
        error: String(e?.message || e),
      };
    }
  }

  /*
   * 1) المسار الصامت. أي نتيجة غير null تعني "تم التعامل مع المهمة" — نجاحاً
   *    أو فشلاً بعد تسليم البايتات — ولا يجوز فتح مربع الحوار بعدها.
   */
  const silent = await attemptSilentPrint(elementId, options);
  if (silent) return silent;

  // 2) مربع حوار الطباعة (الاحتياط الدائم)
  const clone = buildPrintableClone(element);
  return printHtmlContentDetailed(clone.outerHTML, options);
};

/** التوقيع القديم — متوافق مع كل الاستدعاءات الحالية. */
export const printElementDirectly = async (
  elementId: string,
  options: PrintOptions = {}
): Promise<boolean> => {
  const res = await printElementDetailed(elementId, options);
  return res.ok;
};

/**
 * فتح درج النقود على الطابعة النشطة (إن كانت مربوطة مباشرة).
 * نجرّب نفس سلسلة المسارات المستخدمة في الطباعة حتى يعمل الدرج من
 * الأندرويد أيضاً عبر الوسيط المقترن.
 */
export const openCashDrawer = async (): Promise<boolean> => {
  const cfg = getActivePrinterConfig();
  if (!cfg || !RAW_TRANSPORTS.includes(cfg.transport)) return false;

  const discovery = await import('./printerDiscovery');
  const command = discovery.openCashDrawerCommand();
  const { chain, relayPrinterName } = await buildTransportChain(cfg);

  for (const transport of chain) {
    try {
      await discovery.sendRawToPrinter(cfg.id, transport, command, {
        ipAddress: cfg.ipAddress,
        port: cfg.port,
        baudRate: cfg.baudRate,
        printerName: transport === 'relay' ? relayPrinterName || cfg.printerName : cfg.printerName,
        copies: 1,
        docName: 'SEEN POS Cash Drawer',
      });
      return true;
    } catch (e) {
      console.warn(`[printManager] تعذر فتح درج النقود عبر "${transport}":`, e);
    }
  }
  return false;
};
