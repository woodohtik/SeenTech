/**
 * seen-b2b-tax-invoice-official-task.md, phase 3 item 2: a document on A4
 * pages (printing/a4/A4Pages.tsx) as a PDF, one page per PDF page, each a JPEG
 * at quality 0.9 and twice the pixels -- not one long PNG sliced at a random
 * pixel. The pages are drawn at their own 794px width whatever the screen:
 * the zoom that fits them to a phone is set aside while they are drawn.
 */
import { toJpeg } from 'html-to-image';
import { jsPDF } from 'jspdf';

export const A4_PDF_IMAGE = { quality: 0.9, pixelRatio: 2 } as const;
const SHEET = { w: 210, h: 297 }; // mm

/** Where a page's image goes on the sheet: the full sheet for an A4 page; a taller one shrinks to fit, centred. */
export function pageImageBox(widthPx: number, heightPx: number): { x: number; y: number; w: number; h: number } {
  const ratio = heightPx / Math.max(1, widthPx);
  if (ratio <= SHEET.h / SHEET.w + 0.001) return { x: 0, y: 0, w: SHEET.w, h: SHEET.w * ratio };
  const w = SHEET.h / ratio;
  return { x: (SHEET.w - w) / 2, y: 0, w, h: SHEET.h };
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export async function a4PagesPdf(root: HTMLElement): Promise<Blob | null> {
  const pages = Array.from(root.querySelectorAll<HTMLElement>('[data-a4-page]'));
  if (!pages.length) return null;
  const scaled = Array.from(root.querySelectorAll<HTMLElement>('[data-a4-scale]'));
  const zooms = scaled.map((el) => el.style.zoom);
  scaled.forEach((el) => { el.style.zoom = '1'; });
  try {
    await nextFrame();
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      const width = page.offsetWidth;
      const height = page.offsetHeight;
      const jpeg = await toJpeg(page, {
        ...A4_PDF_IMAGE,
        cacheBust: true,
        backgroundColor: '#ffffff',
        width,
        height,
        style: { margin: '0', boxShadow: 'none' },
      });
      if (i > 0) pdf.addPage();
      const box = pageImageBox(width, height);
      pdf.addImage(jpeg, 'JPEG', box.x, box.y, box.w, box.h, undefined, 'FAST');
    }
    return pdf.output('blob');
  } finally {
    scaled.forEach((el, i) => { el.style.zoom = zooms[i]; });
  }
}
