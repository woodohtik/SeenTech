import { labelPrintDocument, normalizeLabelSize, type LabelSize } from './labels';

const SIZE_KEY = 'seen.labelSize';

/** The label size this device prints on (its label printer), remembered here. */
export function readLabelSize(): LabelSize {
  try { return normalizeLabelSize(localStorage.getItem(SIZE_KEY)); } catch { return normalizeLabelSize(null); }
}
export function saveLabelSize(size: LabelSize): void {
  try { localStorage.setItem(SIZE_KEY, size); } catch { /* private mode: the default next time */ }
}

/**
 * Prints labels through the browser's print dialog, where the label printer
 * is chosen. Never the receipt printer's silent path: labels are not a
 * receipt. A hidden frame first; a window when the frame cannot print.
 */
export async function printLabels(labelsHtml: string, size: LabelSize, dir: 'rtl' | 'ltr'): Promise<boolean> {
  const doc = labelPrintDocument(labelsHtml, size, dir);
  const viaFrame = await new Promise<boolean>((resolve) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;inset-inline-start:-9999px;';
    let settled = false;
    const done = (ok: boolean) => { if (!settled) { settled = true; resolve(ok); } };
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        done(true);
      } catch { done(false); }
      setTimeout(() => frame.remove(), 60_000);
    };
    frame.srcdoc = doc;
    document.body.appendChild(frame);
    setTimeout(() => done(false), 5000);
  });
  if (viaFrame) return true;
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(doc);
  w.document.close();
  w.focus();
  w.print();
  return true;
}
