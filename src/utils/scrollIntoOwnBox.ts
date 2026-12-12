/**
 * Brings an element to the middle of the one box that scrolls it, and nothing else.
 *
 * element.scrollIntoView() also scrolls every overflow:hidden box around it. On a page made to fit the
 * window (the new order at 360x640) that moved the whole page up and left the bar 29px above the
 * window's bottom (e2e/golden/22-order-no-scroll.spec.ts). Here only the nearest box with
 * overflow-y auto/scroll and something to scroll moves; with none, the page itself scrolls.
 */
export function scrollIntoOwnBox(el: HTMLElement, behavior: ScrollBehavior = 'smooth'): void {
  let box = el.parentElement;
  while (box && box !== document.body && box !== document.documentElement) {
    const y = getComputedStyle(box).overflowY;
    if ((y === 'auto' || y === 'scroll') && box.scrollHeight > box.clientHeight) break;
    box = box.parentElement;
  }
  const r = el.getBoundingClientRect();
  if (box && box !== document.body && box !== document.documentElement) {
    const b = box.getBoundingClientRect();
    box.scrollTo({ top: box.scrollTop + (r.top - b.top) - (b.height - r.height) / 2, behavior });
    return;
  }
  window.scrollTo({ top: window.scrollY + r.top - (window.innerHeight - r.height) / 2, behavior });
}
