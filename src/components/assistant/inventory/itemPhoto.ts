/**
 * The photo for the item being added (seen-salem-employee-task.md, phase 2, item 4): from the camera or «صورة»
 * in Salem's message box. It is never sent to the AI and never stored unless an item is saved: it waits here,
 * in this page's memory (gone when the page closes), and only the save uploads it -- the variant photos' own
 * bucket and folder (lib/variantImages.ts) -- into the item's main image. One at a time: a newer photo
 * takes the older one's place.
 */
import { uploadVariantImage } from '../../../lib/variantImages';

let kept: Blob | null = null;

export function keepItemPhoto(photo: Blob): void { kept = photo; }
export function hasItemPhoto(): boolean { return kept !== null; }
export function clearItemPhoto(): void { kept = null; }

/** The save's form with the kept photo as its main image. A failed upload saves the item without it. */
export async function photoIntoForm<F extends object>(
  form: F,
  tenantId: string,
  upload: (blob: Blob, tenantId: string) => Promise<string> = uploadVariantImage,
): Promise<F & { mainImage?: string }> {
  if (!kept) return form;
  const photo = kept;
  try {
    const url = await upload(photo, tenantId);
    if (kept === photo) kept = null;
    return { ...form, mainImage: url };
  } catch {
    return form;
  }
}
