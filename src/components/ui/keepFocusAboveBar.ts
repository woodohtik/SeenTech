/**
 * A field reached with Tab is not left under a page's sticky save bar
 * (seen-customer-page-style-prefs-home-tab-task.md, phase 4). scroll-margin
 * keeps most fields above it, but the layout guard found some it did not move
 * (the measurement notes, the notes box on a phone): the field focused is
 * brought just above the bar by its own scroller.
 */
const GAP = 16;

function scrollerOf(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement;
}

export function keepAboveBar(field: HTMLElement, bar: HTMLElement | null): void {
  if (!bar || bar.contains(field)) return;
  const over = field.getBoundingClientRect().bottom - (bar.getBoundingClientRect().top - GAP);
  if (over > 0) scrollerOf(field).scrollTop += over;
}

/** A page opened from a scrolled list starts at its top, its header seen (the app keeps one scroller for every page). */
export function scrollToPageTop(el: HTMLElement | null): void {
  if (el) scrollerOf(el).scrollTop = 0;
}
