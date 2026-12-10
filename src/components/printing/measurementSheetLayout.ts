import { paginateBlocks, type SheetBlockSize } from './sheetPagination';
import type { SheetLayout } from './MeasurementSheet';

/**
 * Measuring the measurement sheet in the browser and spreading its blocks
 * over A4 pages (seen-order-sheet-untaxed-invoice-task.md, phase 1). The
 * sheet is first drawn `measuring` -- each section on one page, not cut --
 * then each block's height read here, then drawn again with the layout.
 */
export interface MeasuredSection { key: string; head: number; probe: number; blocks: SheetBlockSize[] }

const heightOf = (el: Element | null) => (el ? el.getBoundingClientRect().height : 0);

export function measureSections(host: HTMLElement): MeasuredSection[] {
  return Array.from(host.querySelectorAll<HTMLElement>('[data-sheet-page]')).map((page) => ({
    key: page.dataset.section || '',
    head: heightOf(page.querySelector('[data-section-head]')),
    probe: heightOf(page.querySelector('[data-sheet-probe]')),
    blocks: Array.from(page.querySelectorAll<HTMLElement>('[data-block]')).map((b) => ({ id: b.dataset.block || '', height: heightOf(b) })),
  }));
}

/** The room on a page for the head and the blocks. */
export const contentHeight = (pageHeight: number, margin: number) => pageHeight - 2 * margin;

export function layoutSections(measured: readonly MeasuredSection[], pageHeight: number, margin: number): SheetLayout {
  const room = contentHeight(pageHeight, margin);
  return Object.fromEntries(measured.map((s) => [s.key, paginateBlocks(s.blocks, room, s.head, s.probe || s.head)]));
}

/** The dress's drawing beside the list does not fit on its first page: draw them one under the other. */
export function womensNeedsStacking(measured: readonly MeasuredSection[], pageHeight: number, margin: number): boolean {
  const main = measured.find((s) => s.key === 'main');
  const block = main?.blocks.find((b) => b.id === 'figure-list');
  return !!main && !!block && main.head + block.height > contentHeight(pageHeight, margin) + 0.5;
}

/** Pages taller than A4, or whose content runs past their bottom: the sheet would be cut. */
export function overflowingPages(host: HTMLElement, pageHeight: number): { page: string; height: number }[] {
  return Array.from(host.querySelectorAll<HTMLElement>('[data-sheet-page]'))
    .map((el) => ({ page: el.dataset.sheetPage || '', height: Math.max(el.getBoundingClientRect().height, el.scrollHeight) }))
    .filter((p) => p.height > pageHeight + 0.5);
}
