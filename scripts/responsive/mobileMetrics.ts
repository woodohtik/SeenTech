/**
 * seen-mobile-first-task.md, phase 0: the five numbers of the phone table, measured inside the page.
 *
 * Passed to page.evaluate, so self-contained: no imports, no closures. A data row is found by what it
 * says (a fixture name), not by a class, so the same measure holds before and after the screens change.
 */
export type MobileMetrics = {
  /** The fixed or sticky bars over the top of the page, px. */
  chromeTop: number;
  /** The fixed bars over its bottom, px. */
  chromeBottom: number;
  /** The first data row's top, px; null when none is on the first screen. */
  firstDataTop: number | null;
  /** Data rows wholly between the two. */
  fullItems: number;
  /** The smallest side of a visible button, link or field, px; null when there is none. */
  smallestTarget: number | null;
  targetsUnder44: number;
  /** Text fields under 16px: iOS zooms the page into them. */
  inputsUnder16: number;
  /** Data rows side by side on the first screen: 2 when a tablet shows the cards in two columns. */
  columns: number;
  /** How far the page scrolls sideways, px (0 is right: the tablet's rule). */
  overflowX: number;
};

export function mobileMetrics(cfg: { names: string[] }): MobileMetrics {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const shown = (el: Element) => {
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  // A bar: fixed or sticky, most of the width, not a whole-screen layer.
  let chromeTop = 0;
  let bottomEdge = vh;
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    const pos = getComputedStyle(el).position;
    if (pos !== 'fixed' && pos !== 'sticky') continue;
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < vw * 0.9 || r.height > vh * 0.5) continue;
    if (r.top <= 1 && r.bottom > chromeTop) chromeTop = r.bottom;
    if (r.bottom >= vh - 1 && r.top < bottomEdge) bottomEdge = r.top;
  }
  chromeTop = Math.round(chromeTop);
  const chromeBottom = Math.round(vh - bottomEdge);

  // The data rows: the leaf that names a fixture, climbed to the child of the list that holds two or more.
  const main = document.querySelector('main') ?? document.body;
  const leaves = Array.from(main.querySelectorAll('*')).filter((el) => {
    if (!shown(el)) return false;
    const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent ?? '').join(' ');
    return cfg.names.some((name) => own.includes(name));
  });
  const holds = (el: Element) => leaves.some((leaf) => el.contains(leaf));
  const items = new Set<Element>();
  for (const leaf of leaves) {
    let el: Element = leaf;
    // A row is never a screen tall: a list of one climbs no higher than a card.
    while (el.parentElement && el.parentElement !== main && el.parentElement.getBoundingClientRect().height <= 420) {
      const siblings = Array.from(el.parentElement.children).filter(holds);
      if (siblings.length >= 2) break;
      el = el.parentElement;
    }
    items.add(el);
  }
  const rects = Array.from(items).map((el) => el.getBoundingClientRect()).filter((r) => r.bottom > chromeTop && r.top < bottomEdge);
  rects.sort((a, b) => a.top - b.top);
  const firstDataTop = rects.length ? Math.round(rects[0].top) : null;
  const fullItems = rects.filter((r) => r.top >= chromeTop - 1 && r.bottom <= bottomEdge + 1).length;
  const columns = new Set(rects.map((r) => Math.round(r.left / 16))).size;
  const overflowX = Math.max(0, Math.round(document.documentElement.scrollWidth - vw));

  // Touch targets on the first screen.
  let smallestTarget: number | null = null;
  let targetsUnder44 = 0;
  for (const el of Array.from(document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=link]'))) {
    if (!shown(el) || el.closest('[aria-hidden=true]')) continue;
    // A press area wider than the box (a card's whole-card link: after:inset-0) is measured by its ::after,
    // as the touch rule in index.css trusts data-touch-ok.
    const own = el.getBoundingClientRect();
    const after = getComputedStyle(el, '::after');
    const stretched = el.hasAttribute('data-touch-ok') && after.content !== 'none' && after.position === 'absolute' ? el.closest('[data-list-card]') : null;
    const r = stretched ? stretched.getBoundingClientRect() : own;
    if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
    const side = Math.round(Math.min(r.width, r.height));
    if (side < 8) continue; // an icon's hit area drawn by a parent: measured on the parent
    if (smallestTarget == null || side < smallestTarget) smallestTarget = side;
    if (side < 44) targetsUnder44++;
  }

  let inputsUnder16 = 0;
  for (const el of Array.from(document.querySelectorAll('input, textarea, select'))) {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (['checkbox', 'radio', 'hidden', 'range', 'color', 'file', 'button', 'submit'].includes(type)) continue;
    if (!shown(el)) continue;
    if (parseFloat(getComputedStyle(el).fontSize) < 16) inputsUnder16++;
  }
  return { chromeTop, chromeBottom, firstDataTop, fullItems, smallestTarget, targetsUnder44, inputsUnder16, columns, overflowX };
}
