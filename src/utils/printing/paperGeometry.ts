import type { PrintPaperSize } from '../printManager';

// seen-split-large-files-task.md, wave D: moved out of utils/printManager.ts as it was.

/* ================================================================
   1) أدوات مساعدة عامة: الورق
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

/**
 * A page that carries its own margin in what it prints (the measurement
 * sheet's pictures, seen-order-sheet-untaxed-invoice-task.md): the print
 * document's own @page margin and padding set aside. Receipt rolls as they are.
 */
export interface PrintPageOptions {
  /** The @page margin in mm instead of the paper's own; the content gets the width it frees, and no padding. */
  pageMarginMm?: number;
}

export const pageGeometry = (size: PrintPaperSize, pageMarginMm?: number): PaperGeometry => {
  const geo = getPaperGeometry(size);
  if (pageMarginMm == null || geo.thermal) return geo;
  return { ...geo, marginMm: pageMarginMm, contentMm: geo.contentMm + 2 * (geo.marginMm - pageMarginMm), rootPadding: '0' };
};

/**
 * seen-b2b-tax-invoice-official-task.md: a document on its own A4 pages
 * (printing/a4/A4Pages.tsx) is laid out for a 12mm margin, so it breaks where
 * its PDF does; the paper's own 6mm would leave each page 12mm short.
 */
export function withA4PageMargin<T extends PrintPageOptions & { paperSize?: PrintPaperSize }>(element: Element, options: T): T & PrintPageOptions {
  if (options.paperSize !== 'A4' || options.pageMarginMm != null || !element.querySelector('[data-a4-page]')) return options;
  return { ...options, pageMarginMm: 12 };
}
