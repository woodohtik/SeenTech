/**
 * Splitting a sheet's blocks over A4 pages (seen-order-sheet-untaxed-invoice-task.md,
 * phase 1): a block -- a measurement's line, a group of options, the notes --
 * never splits between two pages. What does not fit on a page goes whole to
 * the next one; a block taller than a page has a page of its own (the sheet
 * logs it: nothing is cut silently).
 *
 * `firstPageReserved`: the first page's head (the sheet's header and the
 * section's title); `nextPageReserved`: the shorter head of the pages after it
 * («تابع: … (2 من 2)»). Heights in px; the result is each page's block ids.
 */
export interface SheetBlockSize { id: string; height: number }

const EPSILON = 0.5;

export function paginateBlocks(
  blocks: readonly SheetBlockSize[], pageHeight: number, firstPageReserved: number, nextPageReserved: number,
): string[][] {
  const pages: string[][] = [[]];
  let used = firstPageReserved;
  for (const block of blocks) {
    const page = pages[pages.length - 1];
    if (page.length === 0 || used + block.height <= pageHeight + EPSILON) {
      page.push(block.id);
      used += block.height;
      continue;
    }
    pages.push([block.id]);
    used = nextPageReserved + block.height;
  }
  return pages;
}
