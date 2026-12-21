import { expect, type Locator, type Page } from '@playwright/test';
import { expectNoPageScroll } from './fitGuard';

// seen-order-measure-inline-task.md: the new order with its measurements and preferences on one page, by what is
// drawn -- no scroll of the page, none inside it, nothing off the window, nothing on another, every measurement
// reached on the thobe, a button for every preference and no arrow. Asked by 23-piece-no-scroll.spec.ts at the task's ten sizes.

/** The task's ten windows. */
export const ORDER_SIZES: ReadonlyArray<readonly [number, number]> = [
  [1366, 657], [1280, 720], [1536, 730], [1440, 900], [1920, 1080], [1180, 700], [1024, 768], [768, 1024], [390, 844], [360, 640],
];
export const VIEWS = ['بيانات', 'رسومي', 'بيانات ورسم'] as const;
export type View = typeof VIEWS[number];

export type Fit = {
  inner: [number, number]; bar: number; ok: [number, number, number, number];
  scrollable: string[]; holdsMore: string[]; out: string[]; over: string[]; short: string[]; under14: string[];
  fields: number; pages: number; cards: number; more: number; chosen: number;
  /** The buttons whose preference is chosen. */
  chosenCards: number;
  /** The cards in the measurements' own box: «رسومي» on a computer. */
  around: number;
  /** seen-pref-shape-cards-task.md: the chosen ones' buttons with no drawing, and those whose drawing is not on the thobe's side. */
  bare: string[]; aside: string[];
  /** seen-figure-measures-on-thobe-task.md: anything drawn from the thobe to a preference, the measurements' boxes whose middle is off the garment, and the names cut in a small box. */
  arrows: string[]; offThobe: string[]; cutNames: string[];
  /** The narrowest and the widest card on screen. */
  cardWidths: [number, number];
};
export const orderFit = (page: Page) => page.evaluate((): Fit => {
  const piece = document.querySelector<HTMLElement>('[data-tailoring-order-form]')!;
  const shown = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const name = (e: Element) => e.id || e.getAttribute('data-callout') || e.getAttribute('data-field') || e.getAttribute('data-mark') || e.getAttribute('aria-label')
    || `${e.tagName.toLowerCase()}.${(e.getAttribute('class') || '').slice(0, 28)} «${(e.textContent || '').trim().slice(0, 14)}»`;
  const hits = (a: DOMRect, z: DOMRect) => a.left < z.right - 1 && z.left < a.right - 1 && a.top < z.bottom - 1 && z.top < a.bottom - 1;
  const bar = piece.querySelector('[data-order-actions]')!;
  const barBox = bar.getBoundingClientRect();
  const ok = piece.querySelector('[data-order-save]')!.getBoundingClientRect();
  // Under 900px the bar is the page's foot; on a computer the save is in the column beside, and the window's edge is.
  const foot = innerWidth < 900 ? barBox.top : innerHeight;
  const box = piece.querySelector<HTMLElement>('[data-measure-fields]');
  const panel = piece.querySelector<HTMLElement>('[data-measure-panel]');
  const scrollable: string[] = []; const holdsMore: string[] = []; const out: string[] = []; const over: string[] = []; const short: string[] = [];
  const offThobe: string[] = []; const cutNames: string[] = [];
  let around = 0; let aroundMore: Element | null = null;

  // Nothing is given a scroll, and nothing holds more than it shows (a pixel is the rounding of a line of text).
  // Not what is kept for a screen reader alone (a 1px box), nor what is in one.
  const unseen = (e: Element) => { const r = e.getBoundingClientRect(); return (r.width <= 1 && r.height <= 1) || !!e.closest('.sr-only'); };
  for (const e of [piece, ...piece.querySelectorAll<HTMLElement>('*')]) {
    if (!(e instanceof HTMLElement) || !shown(e) || unseen(e)) continue;
    const s = getComputedStyle(e);
    const typed = e.tagName === 'INPUT' || e.tagName === 'TEXTAREA';
    // The money's column and the phone's «القطع» may scroll on a window lower than the ones here; they hold no more than they show (below).
    if (!typed && !e.matches('[data-order-side], [data-order-pieces]') && /auto|scroll/.test(`${s.overflowX} ${s.overflowY}`)) scrollable.push(name(e));
    if (typed || e.clientHeight === 0) continue;
    // A figure in a closed line («450.00», a tight line height) draws a pixel or two past its line: words, not a scroll.
    // So does a measurement's name on two lines.
    const words = e.tagName === 'SPAN' && s.overflowY === 'visible';
    if (!words && e.scrollHeight > e.clientHeight + (e.tagName === 'LABEL' ? 2 : 1)) holdsMore.push(`${name(e)} ${e.scrollHeight}/${e.clientHeight}`);
    // Sideways, in the two boxes (the bar is drawn into the page's side margins on purpose). A name cut with «…» is
    // not a scroll, nor is the count on a scissors mark's corner.
    if ((box?.contains(e) || panel?.contains(e)) && s.textOverflow !== 'ellipsis' && !e.closest('[data-mark]') && e.scrollWidth > e.clientWidth + 1) holdsMore.push(`${name(e)} ${e.scrollWidth}/${e.clientWidth} wide`);
  }

  // Every button and field of the page is whole in the window, and nothing lies over its middle.
  for (const e of [...piece.querySelectorAll<HTMLElement>('input, button')].filter((e) => shown(e) && !unseen(e))) {
    const r = e.getBoundingClientRect();
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) { out.push(`window ${name(e)} ${Math.round(r.top)}-${Math.round(r.bottom)}`); continue; }
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (top && !e.contains(top) && !top.contains(e)) over.push(`${name(e)} under ${name(top)}`);
  }

  // Every field of the measurements is whole in its box and over the bar; none on another.
  let fields = 0;
  if (box && shown(box)) {
    const b = box.getBoundingClientRect();
    const inputs = [...box.querySelectorAll('input')].filter(shown);
    fields = inputs.length;
    const whole = (e: Element) => { const r = e.getBoundingClientRect(); return r.top >= b.top - 1 && r.bottom <= b.bottom + 1 && r.left >= b.left - 1 && r.right <= b.right + 1 && r.bottom <= foot + 1; };
    for (const e of [...inputs, ...box.querySelectorAll('[data-figure-chip], [data-note-button], [data-fit-pager] button, [data-mark]')]) if (shown(e) && !whole(e)) out.push(name(e));
    const chips = [...box.querySelectorAll('[data-figure-chip], [data-mark]')].filter(shown);
    for (const group of [inputs, chips]) {
      for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
        if (hits(group[i].getBoundingClientRect(), group[j].getBoundingClientRect())) over.push(`${name(group[i])} / ${name(group[j])}`);
      }
    }
    // «رسومي»: each measurement's box is on the garment itself, its middle in the drawing's own box; a small box's
    // empty field shows the whole name.
    const art = box.querySelector('[data-fit-figure] > svg[style*="left"]')?.getBoundingClientRect();
    for (const chip of [...box.querySelectorAll<HTMLElement>('[data-figure-chip]:not([data-open])')].filter(shown)) {
      const r = chip.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2;
      if (art && (x < art.left - 1 || x > art.right + 1 || y < art.top - 1 || y > art.bottom + 1)) offThobe.push(name(chip));
      const typed = chip.querySelector<HTMLInputElement>('input');
      if (!chip.hasAttribute('data-small') || !typed || typed.value) continue;
      const said = getComputedStyle(typed, '::placeholder'); const pen = document.createElement('canvas').getContext('2d')!;
      pen.font = `${said.fontWeight} ${said.fontSize} ${said.fontFamily}`;
      const needs = Math.ceil(pen.measureText(typed.placeholder).width);
      if (needs > typed.clientWidth) cutNames.push(`${name(chip)} «${typed.placeholder}» ${needs}/${typed.clientWidth}`);
    }
    // On a computer the preferences are buttons around this same thobe: each whole in the box, none on another nor on
    // a measurement's box.
    const cardsHere = [...box.querySelectorAll('[data-callout], [data-prefs-more]')].filter(shown);
    around = cardsHere.filter((c) => c.hasAttribute('data-callout')).length;
    aroundMore = cardsHere.find((c) => c.hasAttribute('data-prefs-more')) ?? null;
    const boxes = [...box.querySelectorAll('[data-figure-chip]')].filter(shown);
    for (const c of cardsHere) if (!whole(c)) out.push(`card ${name(c)}`);
    for (let i = 0; i < cardsHere.length; i++) {
      for (let j = i + 1; j < cardsHere.length; j++) if (hits(cardsHere[i].getBoundingClientRect(), cardsHere[j].getBoundingClientRect())) over.push(`${name(cardsHere[i])} / ${name(cardsHere[j])}`);
      for (const chip of boxes) if (hits(cardsHere[i].getBoundingClientRect(), chip.getBoundingClientRect())) over.push(`${name(cardsHere[i])} / ${name(chip)}`);
    }
    // A field is 44px at least where it is typed in; on the drawing its closed box is, or on a small thobe a 34px one, and opens to a 48px field.
    for (const i of inputs) {
      const chip = i.closest('[data-figure-chip]');
      const h = (chip ?? i).getBoundingClientRect().height;
      if (h < (chip?.hasAttribute('data-small') ? 34 : 44)) short.push(`${name(i)} ${h}`);
    }
  }
  // The side column: its two fields, and the cards of what is chosen -- in the stage, off each other and off the thobe.
  const stage = panel?.querySelector('[data-prefs-stage]');
  const cardEls = stage && shown(stage) ? [...stage.querySelectorAll('[data-callout]')].filter(shown) : [];
  // In the stage, or on the heading's button when every line is a chosen one's.
  const moreEl = stage && shown(stage) ? panel!.querySelector('[data-prefs-more]') : null;
  if (panel && shown(panel)) {
    for (const i of [...panel.querySelectorAll('input')].filter(shown)) { const r = i.getBoundingClientRect(); if (r.top < -1 || r.bottom > foot + 1 || r.left < -1 || r.right > innerWidth + 1) out.push(name(i)); }
    if (stage && shown(stage)) {
      const s = stage.getBoundingClientRect();
      const thobe = stage.querySelector('[data-measure-thobe]');
      const things = [...cardEls, ...(moreEl && stage.contains(moreEl) ? [moreEl] : [])];
      for (const c of things) { const r = c.getBoundingClientRect(); if (r.top < s.top - 1 || r.bottom > s.bottom + 1 || r.left < s.left - 1 || r.right > s.right + 1) out.push(`card ${name(c)}`); }
      const all = [...things, ...(thobe ? [thobe] : [])];
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        if (hits(all[i].getBoundingClientRect(), all[j].getBoundingClientRect())) over.push(`${name(all[i])} / ${name(all[j])}`);
      }
    }
  }
  // seen-pref-shape-cards-task.md: every chosen one's button has its option's drawing (the test shop's options are all
  // built in), on the thobe's side of it; a button under 100px is words alone. Nothing joins one to the thobe.
  const allCards = [...piece.querySelectorAll<HTMLElement>('[data-callout]')].filter(shown);
  const bare = allCards.filter((c) => c.hasAttribute('data-chosen') && c.getBoundingClientRect().width >= 100 && !c.querySelector('[data-pref-shape] svg')).map(name);
  const aside = allCards.filter((c) => {
    const drawing = c.querySelector('[data-pref-shape]');
    if (!drawing) return false;
    const card = c.getBoundingClientRect(); const d = drawing.getBoundingClientRect();
    const left = d.left + d.width / 2 < card.left + card.width / 2;
    return (c.getAttribute('data-callout-side') === 'R') !== left || d.top < card.top || d.bottom > card.bottom || d.left < card.left || d.right > card.right;
  }).map(name);
  const arrows = [...piece.querySelectorAll('[data-prefs-arrows], [data-prefs-arrow], [data-arrow-dot], [data-callout-leads], [data-callout-lines], [data-lead]')].map((e) => e.outerHTML.slice(0, 60));
  const widths = allCards.map((c) => Math.round(c.getBoundingClientRect().width));
  // 14px at least, but the small marks the task names (a measurement's number, its name on the drawing, a card's group).
  const under14 = [...piece.querySelectorAll('label, button, p, span, input, h2, h3')].filter(shown)
    .filter((e) => (e.textContent || '').trim() && e.children.length === 0 && !e.closest('[data-fit-small]') && parseFloat(getComputedStyle(e).fontSize) < 14)
    .map((e) => `${e.textContent!.trim().slice(0, 16)} ${getComputedStyle(e).fontSize}`);
  return {
    inner: [innerWidth, innerHeight], bar: Math.round(barBox.bottom),
    ok: [Math.round(ok.left), Math.round(ok.top), Math.round(ok.right), Math.round(ok.bottom)],
    scrollable, holdsMore, out, over, short, under14: [...new Set(under14)], fields,
    pages: Number(piece.querySelector('[data-measurement-view]')?.getAttribute('data-fit-pages') ?? 0),
    cards: cardEls.length + around, more: Number(((moreEl ?? aroundMore)?.textContent || '').replace(/\D/g, '')),
    around, chosenCards: allCards.filter((c) => c.hasAttribute('data-chosen')).length, bare, aside, arrows, offThobe, cutNames, cardWidths: [widths.length ? Math.min(...widths) : 0, widths.length ? Math.max(...widths) : 0],
    chosen: Number(piece.querySelector('[data-prefs-count]')?.getAttribute('data-prefs-count') ?? 0),
  };
});

const phone = (page: Page) => page.viewportSize()!.width < 900;

export async function expectOrderFits(page: Page, what: string, { sideScrolls }: { sideScrolls?: boolean } = {}): Promise<Fit> {
  await expectNoPageScroll(page, what);
  const m = await orderFit(page);
  if (phone(page)) expect(Math.abs(m.inner[1] - m.bar), `${what}: the bar is on the bottom edge`).toBeLessThanOrEqual(1);
  expect(m.ok[0], `${what}: «حفظ الطلب» starts on screen`).toBeGreaterThanOrEqual(0);
  expect(m.ok[1], `${what}: «حفظ الطلب» starts on screen`).toBeGreaterThanOrEqual(0);
  expect(m.ok[2], `${what}: «حفظ الطلب» ends on screen (${m.ok[2]} of ${m.inner[0]})`).toBeLessThanOrEqual(m.inner[0]);
  expect(m.ok[3], `${what}: «حفظ الطلب» ends on screen (${m.ok[3]} of ${m.inner[1]})`).toBeLessThanOrEqual(m.inner[1]);
  expect(m.scrollable, `${what}: given a scroll of its own (overflow auto or scroll)`).toEqual([]);
  // `sideScrolls`: a window under 650px high with «نقدي + شبكة» showing; only the money's column may hold more, never the save.
  expect(m.holdsMore.filter((h) => !sideScrolls || !h.startsWith('div.flex min-h-0 flex-1 flex-col')), `${what}: holds more than it shows`).toEqual([]);
  if (!sideScrolls) expect(m.out, `${what}: not whole on screen, or under the bar`).toEqual([]);
  if (!sideScrolls) expect(m.over, `${what}: one on another`).toEqual([]);
  expect(m.arrows, `${what}: an arrow, a dot or a line from the thobe to a preference`).toEqual([]);
  expect(m.offThobe, `${what}: a measurement's box off the garment`).toEqual([]);
  // The nine every shop starts with; a shop's own longer names are whole in the box's title and when it opens.
  if (m.pages <= 1) expect(m.cutNames, `${what}: a measurement's name cut in its small box`).toEqual([]);
  expect(m.bare, `${what}: a chosen preference's button with no drawing of its option`).toEqual([]);
  expect(m.aside, `${what}: a card's drawing not on the thobe's side of it, or not whole in it`).toEqual([]);
  expect(m.cardWidths[1], `${what}: a card wider than 150`).toBeLessThanOrEqual(150);
  expect(m.short, `${what}: a measurement's field under 44px`).toEqual([]);
  expect(m.under14, `${what}: text under 14px`).toEqual([]);
  return m;
}

export const viewTab = (form: Locator, view: View) =>
  form.locator('[data-measure-views]').getByRole('tab', { name: view === 'بيانات' ? /^بيانات(\s*\(|$)/ : new RegExp(`^${view}${view === 'رسومي' ? '' : '(\\s*\\(|$)'}`) });
export const measureField = (form: Locator, key: string) => form.locator(`[data-measure-fields] #mfit-${key}`);

/** The three views one after the other: every one of the `count` measurements is shown whole, all at once when `pages` is 1, else a page at a time. */
export async function expectEveryView(page: Page, form: Locator, what: string, count: number, pages: 1 | 'any', options?: { sideScrolls?: boolean }) {
  await expect(form.locator('[data-measure-views] [role="tab"]'), `${what}: the three views' buttons`).toHaveCount(3);
  for (const view of VIEWS) {
    await viewTab(form, view).click();
    await expect(viewTab(form, view)).toHaveAttribute('aria-selected', 'true');
    await expect(form.locator('[data-measurement-view]')).toHaveAttribute('data-measurement-view', view === 'بيانات' ? 'data' : view === 'رسومي' ? 'figure' : 'data_drawing');
    await page.waitForTimeout(300);
    const first = await expectOrderFits(page, `${what} «${view}»`, options);
    // The smallest phone's drawing holds six at a time (the task's table).
    if (pages === 1 && !(view !== 'بيانات' && page.viewportSize()!.height <= 640)) expect(first.pages, `${what} «${view}»: shown in one go`).toBe(1);
    const pager = form.locator('[data-fit-pager] button');
    await expect(pager, `${what} «${view}»: the pager only when the screen cannot hold them all`).toHaveCount(first.pages > 1 ? first.pages : 0);
    let seen = first.fields;
    for (let i = 1; i < first.pages; i++) {
      await pager.nth(i).click();
      await expect(pager.nth(i)).toHaveAttribute('aria-pressed', 'true');
      await page.waitForTimeout(200);
      seen += (await expectOrderFits(page, `${what} «${view}», ${await pager.nth(i).textContent()}`, options)).fields;
    }
    expect(seen, `${what} «${view}»: no measurement is dropped`).toBe(count);
    if (first.pages > 1) await pager.first().click();
  }
}

/** The preferences on screen: their tab on a phone, the area's own second tab on a narrow computer, beside or around the measurements otherwise. */
export async function showPrefs(form: Locator): Promise<void> {
  if (phone(form.page())) { await form.locator('[data-order-tabs] [data-tab="prefs"]').click(); return; }
  const inner = form.locator('[data-order-measure] [data-measure-tabs] [data-tab="figure"]');
  if (await inner.count()) await inner.click();
}
export async function showMeasures(form: Locator): Promise<void> {
  if (phone(form.page())) { await form.locator('[data-order-tabs] [data-tab="measures"]').click(); return; }
  const inner = form.locator('[data-order-measure] [data-measure-tabs] [data-tab="measures"]');
  if (await inner.count()) await inner.click();
}

/** Each of the thirteen preferences has its button, or is counted behind «+العدد تفضيلات» -- no chosen one while another shows. */
export async function expectPrefs(page: Page, what: string, chosen: number, options?: { sideScrolls?: boolean }): Promise<Fit> {
  const m = await expectOrderFits(page, what, options);
  expect(m.chosen, `${what}: the heading counts what is chosen`).toBe(chosen);
  expect(m.cards + m.more, `${what}: every preference has a button, or is behind «+العدد تفضيلات»`).toBe(13);
  if (m.chosenCards < chosen) expect(m.chosenCards, `${what}: one not chosen shows while a chosen one is hidden`).toBe(m.cards);
  // Six chosen, three a side: all shown on every window, the shortest too.
  if (chosen <= 6) expect(m.chosenCards, `${what}: every chosen one is on screen`).toBe(chosen);
  expect(m.cards, `${what}: buttons beside the thobe`).toBeGreaterThan(0);
  return m;
}

/**
 * The whole page at the window it is given: four pieces, «نقدي + شبكة» showing, the three views with `count`
 * measurements, and `chosen` preferences. On a phone each of the four tabs.
 */
export async function expectWholeOrderFits(page: Page, form: Locator, what: string, { count, chosen }: { count: number; chosen: number }) {
  const { height } = page.viewportSize()!;
  const small = phone(page);
  const tab = async (key: 'pieces' | 'measures' | 'prefs' | 'pay') => { if (small) await form.locator(`[data-order-tabs] [data-tab="${key}"]`).click(); };
  await expect(form.locator('[data-order-tabs] [data-tab]'), `${what}: four tabs on a phone, none on a computer`).toHaveCount(small ? 4 : 0);
  if (small) await tab('pieces');
  for (let i = 0; i < 3; i++) await form.locator('[data-order-add-piece]').click();
  const line = small ? form.locator('[data-order-pieces] [data-order-piece-tabs]') : form.locator('[data-order-measure] [data-order-piece-tabs]');
  const inLine = await line.locator('[data-order-piece]').count();
  const behind = line.locator('[data-order-pieces-more]');
  const more = (await behind.count()) ? Number(((await behind.textContent()) || '').replace(/\D/g, '')) : 0;
  expect(inLine + more, `${what}: the four pieces are buttons in the line, or behind «+N»`).toBe(4);
  // The first piece is the one with the customer's preferences.
  await line.locator('[data-order-piece="0"]').click();
  await expect(form.locator('[data-order-piece-card="0"]')).toBeVisible();
  await form.locator('#order-item-0-price').fill('450');
  if (small) await expectOrderFits(page, `${what}, «القطع»`);
  await tab('pay');
  const money = form.locator('[data-order-money]');
  await money.getByRole('button', { name: 'مدفوع', exact: true }).click();
  await money.getByRole('button', { name: 'نقدي + شبكة' }).click();
  await expect(money.locator('[data-split-field]')).toHaveCount(2);
  const options = { sideScrolls: !small && height < 650 };
  if (small) await expectOrderFits(page, `${what}, «الدفع»`);
  await showMeasures(form);
  await expectEveryView(page, form, what, count, count <= 9 ? 1 : 'any', options);
  await viewTab(form, 'بيانات').click();
  await showPrefs(form);
  await page.waitForTimeout(300);
  await expectPrefs(page, `${what}, the preferences`, chosen, options);
  await expect(form.getByRole('textbox', { name: 'إضافات أخرى' })).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'التطريز' })).toBeVisible();
  // «رسومي» with room around its thobe: the same buttons there, none on a measurement's box.
  await showMeasures(form);
  await viewTab(form, 'رسومي').click();
  await page.waitForTimeout(300);
  const around = (await form.locator('[data-measure-fields] [data-figure-tools]').count()) > 0;
  if (around) {
    await expect(form.locator('[data-measure-panel]'), `${what}: no preferences' box beside «رسومي»`).toHaveCount(0);
    const m = await expectPrefs(page, `${what} «رسومي», the preferences around`, chosen, options);
    expect(m.around, `${what}: the cards are in the measurements' box`).toBe(m.cards);
  }
  return { around };
}
