import { expect, test, type Locator, type Page } from '@playwright/test';
import { db } from './db';
import { CUSTOMER, SHOP } from './fixtures';
import { FIT_SIZES, expectNoPageScroll } from './fitGuard';
import { signIn, signInAs } from './helpers';
import { VERTICAL_SHOPS } from './verticals/shops';

// seen-piece-measure-fit-screen-task.md, phase 4: a piece's «المقاسات والتفضيلات» has no scroll at all --
// not the page, not the measurements' box, not anything in it -- at the eight sizes, in the shop's three
// views («بيانات», «رسومي», «بيانات ورسم»), for a thobe and for a dress, with nine and with sixteen
// measurements. Every field is whole on screen (nine at a time only where a screen cannot hold them all),
// none on another; the chosen preferences are cards beside the thobe, none on another nor on the thobe,
// with six and with thirteen of them -- and in «رسومي» on a computer around the measurements' own thobe, no
// arrow under a measurement's box (the update of 8 December). It replaces «the view scrolls inside its box» of
// seen-piece-measure-views-restore-task.md.
const WOMENS = VERTICAL_SHOPS.find((s) => s.vertical === 'womens_tailoring')!;
const VIEWS = ['بيانات', 'رسومي', 'بيانات ورسم'] as const;

type Fit = {
  inner: [number, number]; bar: number; ok: [number, number, number, number];
  scrollable: string[]; holdsMore: string[]; out: string[]; over: string[]; short: string[]; under: string[]; under14: string[];
  fields: number; pages: number; cards: number; more: number; chosen: number;
  /** The cards in the measurements' own box: «رسومي» on a computer. */
  around: number;
  /** seen-pref-shape-cards-task.md: the cards with no drawing, those whose drawing is not on the thobe's side, and the arrows under a card. */
  bare: string[]; aside: string[]; crossed: string[];
  /** The narrowest and the widest card on screen. */
  cardWidths: [number, number];
};
const fit = (page: Page) => page.evaluate((): Fit => {
  const piece = document.querySelector<HTMLElement>('[data-order-line-page]')!;
  const shown = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const name = (e: Element) => e.id || e.getAttribute('data-callout') || e.getAttribute('data-field') || e.getAttribute('data-mark') || e.getAttribute('aria-label')
    || `${e.tagName.toLowerCase()}.${(e.getAttribute('class') || '').slice(0, 28)} «${(e.textContent || '').trim().slice(0, 14)}»`;
  const hits = (a: DOMRect, z: DOMRect) => a.left < z.right - 1 && z.left < a.right - 1 && a.top < z.bottom - 1 && z.top < a.bottom - 1;
  const bar = piece.querySelector('[data-order-actions]')!;
  const barBox = bar.getBoundingClientRect();
  const ok = bar.querySelector('button:last-of-type')!.getBoundingClientRect();
  const box = piece.querySelector<HTMLElement>('[data-measure-fields]');
  const panel = piece.querySelector<HTMLElement>('[data-measure-panel]');
  const scrollable: string[] = []; const holdsMore: string[] = []; const out: string[] = []; const over: string[] = []; const short: string[] = []; const under: string[] = [];
  let around = 0; let aroundMore: Element | null = null;

  // Nothing is given a scroll, and nothing holds more than it shows (a pixel is the rounding of a line of text).
  // Not what is kept for a screen reader alone (a 1px box), nor what is in one.
  const unseen = (e: Element) => { const r = e.getBoundingClientRect(); return (r.width <= 1 && r.height <= 1) || !!e.closest('.sr-only'); };
  for (const e of [piece, ...piece.querySelectorAll<HTMLElement>('*')]) {
    if (!(e instanceof HTMLElement) || !shown(e) || unseen(e)) continue;
    const s = getComputedStyle(e);
    const typed = e.tagName === 'INPUT' || e.tagName === 'TEXTAREA';
    if (!typed && /auto|scroll/.test(`${s.overflowX} ${s.overflowY}`)) scrollable.push(name(e));
    if (typed || e.clientHeight === 0) continue;
    if (e.scrollHeight > e.clientHeight + 1) holdsMore.push(`${name(e)} ${e.scrollHeight}/${e.clientHeight}`);
    // Sideways, in the two boxes (the bar is drawn into the page's side margins on purpose). A name cut with «…» is
    // not a scroll, nor is the count on a scissors mark's corner.
    if ((box?.contains(e) || panel?.contains(e)) && s.textOverflow !== 'ellipsis' && !e.closest('[data-mark]') && e.scrollWidth > e.clientWidth + 1) holdsMore.push(`${name(e)} ${e.scrollWidth}/${e.clientWidth} wide`);
  }

  // Every field of the measurements is whole in its box and over the bar; none on another.
  let fields = 0;
  if (box && shown(box)) {
    const b = box.getBoundingClientRect();
    const inputs = [...box.querySelectorAll('input')].filter(shown);
    fields = inputs.length;
    const whole = (e: Element) => { const r = e.getBoundingClientRect(); return r.top >= b.top - 1 && r.bottom <= b.bottom + 1 && r.left >= b.left - 1 && r.right <= b.right + 1 && r.bottom <= barBox.top + 1; };
    for (const e of [...inputs, ...box.querySelectorAll('[data-figure-chip], [data-note-button], [data-fit-pager] button, [data-mark]')]) if (shown(e) && !whole(e)) out.push(name(e));
    const chips = [...box.querySelectorAll('[data-figure-chip], [data-mark]')].filter(shown);
    for (const group of [inputs, chips]) {
      for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
        if (hits(group[i].getBoundingClientRect(), group[j].getBoundingClientRect())) over.push(`${name(group[i])} / ${name(group[j])}`);
      }
    }
    // «رسومي» on a computer (the update of 8 December): the chosen preferences are cards around this same thobe.
    // Each whole in the box, none on another nor on a measurement's box; no arrow passes under a measurement's
    // box (every 3px along it, from its dot to its card), and no box covers a preference's dot.
    const cardsHere = [...box.querySelectorAll('[data-callout], [data-prefs-more]')].filter(shown);
    around = cardsHere.filter((c) => c.hasAttribute('data-callout')).length;
    aroundMore = cardsHere.find((c) => c.hasAttribute('data-prefs-more')) ?? null;
    const boxes = [...box.querySelectorAll('[data-figure-chip]')].filter(shown);
    for (const c of cardsHere) if (!whole(c)) out.push(`card ${name(c)}`);
    for (let i = 0; i < cardsHere.length; i++) {
      for (let j = i + 1; j < cardsHere.length; j++) if (hits(cardsHere[i].getBoundingClientRect(), cardsHere[j].getBoundingClientRect())) over.push(`${name(cardsHere[i])} / ${name(cardsHere[j])}`);
      for (const chip of boxes) if (hits(cardsHere[i].getBoundingClientRect(), chip.getBoundingClientRect())) over.push(`${name(cardsHere[i])} / ${name(chip)}`);
    }
    for (const arrow of box.querySelectorAll<SVGGElement>('[data-prefs-arrows] [data-prefs-arrow]')) {
      const origin = arrow.ownerSVGElement!.getBoundingClientRect();
      const line = arrow.querySelector<SVGPathElement>('[data-arrow-line]')!;
      const dot = arrow.querySelector<SVGCircleElement>('[data-arrow-dot]')!;
      const points = [{ x: dot.cx.baseVal.value, y: dot.cy.baseVal.value }];
      for (let at = 0, length = line.getTotalLength(); at <= length; at += 3) points.push(line.getPointAtLength(at));
      const covered = boxes.find((chip) => {
        const r = chip.getBoundingClientRect();
        return points.some((p) => origin.left + p.x > r.left && origin.left + p.x < r.right && origin.top + p.y > r.top && origin.top + p.y < r.bottom);
      });
      if (covered) under.push(`${arrow.getAttribute('data-prefs-arrow')} under ${name(covered)}`);
    }
    // A field is 44px at least where it is typed in; on the drawing its closed box is, and opens to a 48px field.
    for (const i of inputs) {
      const chip = i.closest('[data-figure-chip]');
      const h = (chip ?? i).getBoundingClientRect().height;
      if (h < 44) short.push(`${name(i)} ${h}`);
    }
  }
  // The side column: its two fields, and the cards of what is chosen -- in the stage, off each other and off the thobe.
  const stage = panel?.querySelector('[data-prefs-stage]');
  const cardEls = stage && shown(stage) ? [...stage.querySelectorAll('[data-callout]')].filter(shown) : [];
  const moreEl = stage && shown(stage) ? stage.querySelector('[data-prefs-more]') : null;
  if (panel && shown(panel)) {
    for (const i of [...panel.querySelectorAll('input')].filter(shown)) { const r = i.getBoundingClientRect(); if (r.top < -1 || r.bottom > barBox.top + 1 || r.left < -1 || r.right > innerWidth + 1) out.push(name(i)); }
    if (stage && shown(stage)) {
      const s = stage.getBoundingClientRect();
      const thobe = stage.querySelector('[data-measure-thobe]');
      const things = [...cardEls, ...(moreEl ? [moreEl] : [])];
      for (const c of things) { const r = c.getBoundingClientRect(); if (r.top < s.top - 1 || r.bottom > s.bottom + 1 || r.left < s.left - 1 || r.right > s.right + 1) out.push(`card ${name(c)}`); }
      const all = [...things, ...(thobe ? [thobe] : [])];
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        if (hits(all[i].getBoundingClientRect(), all[j].getBoundingClientRect())) over.push(`${name(all[i])} / ${name(all[j])}`);
      }
    }
  }
  // seen-pref-shape-cards-task.md: every card has its option's drawing (the test shop's options are all built in), on
  // the thobe's side of the card -- where its arrow comes in. A card under 100px is words alone. No arrow passes under
  // a card: each ends on its own card's edge and crosses no other.
  const allCards = [...piece.querySelectorAll<HTMLElement>('[data-callout]')].filter(shown);
  const bare = allCards.filter((c) => c.getBoundingClientRect().width >= 100 && !c.querySelector('[data-pref-shape] svg')).map(name);
  const aside = allCards.filter((c) => {
    const drawing = c.querySelector('[data-pref-shape]');
    if (!drawing) return false;
    const card = c.getBoundingClientRect(); const d = drawing.getBoundingClientRect();
    const left = d.left + d.width / 2 < card.left + card.width / 2;
    return (c.getAttribute('data-callout-side') === 'R') !== left || d.top < card.top || d.bottom > card.bottom || d.left < card.left || d.right > card.right;
  }).map(name);
  const crossed: string[] = [];
  for (const arrow of piece.querySelectorAll<SVGGElement>('[data-prefs-arrows] [data-prefs-arrow]')) {
    const svg = arrow.ownerSVGElement!;
    if (!shown(svg)) continue;
    const origin = svg.getBoundingClientRect();
    const line = arrow.querySelector<SVGPathElement>('[data-arrow-line]')!;
    const points: DOMPoint[] = [];
    for (let at = 0, length = line.getTotalLength(); at <= length; at += 3) points.push(line.getPointAtLength(at));
    const own = arrow.getAttribute('data-prefs-arrow');
    const on = allCards.find((c) => {
      if (c.getAttribute('data-callout') === own) return false;
      const r = c.getBoundingClientRect();
      return points.some((q) => origin.left + q.x > r.left + 1 && origin.left + q.x < r.right - 1 && origin.top + q.y > r.top + 1 && origin.top + q.y < r.bottom - 1);
    });
    if (on) crossed.push(`${own} under the card ${name(on)}`);
  }
  const widths = allCards.map((c) => Math.round(c.getBoundingClientRect().width));
  // 14px at least, but the small marks the task names (a measurement's number, its name on the drawing, a card's group).
  const under14 = [...piece.querySelectorAll('label, button, p, span, input, h2, h3')].filter(shown)
    .filter((e) => (e.textContent || '').trim() && e.children.length === 0 && !e.closest('[data-fit-small]') && parseFloat(getComputedStyle(e).fontSize) < 14)
    .map((e) => `${e.textContent!.trim().slice(0, 16)} ${getComputedStyle(e).fontSize}`);
  return {
    inner: [innerWidth, innerHeight], bar: Math.round(barBox.bottom),
    ok: [Math.round(ok.left), Math.round(ok.top), Math.round(ok.right), Math.round(ok.bottom)],
    scrollable, holdsMore, out, over, short, under, under14: [...new Set(under14)], fields,
    pages: Number(piece.querySelector('[data-measurement-view]')?.getAttribute('data-fit-pages') ?? 0),
    cards: cardEls.length + around, more: Number(((moreEl ?? aroundMore)?.textContent || '').replace(/\D/g, '')),
    around, bare, aside, crossed, cardWidths: [widths.length ? Math.min(...widths) : 0, widths.length ? Math.max(...widths) : 0],
    chosen: Number(piece.querySelector('[data-prefs-count]')?.getAttribute('data-prefs-count') ?? 0),
  };
});

async function expectFits(page: Page, what: string) {
  await expectNoPageScroll(page, what);
  const m = await fit(page);
  expect(Math.abs(m.inner[1] - m.bar), `${what}: the bar is on the bottom edge`).toBeLessThanOrEqual(1);
  expect(m.ok[0], `${what}: «موافق» starts on screen`).toBeGreaterThanOrEqual(0);
  expect(m.ok[1], `${what}: «موافق» starts on screen`).toBeGreaterThanOrEqual(0);
  expect(m.ok[2], `${what}: «موافق» ends on screen (${m.ok[2]} of ${m.inner[0]})`).toBeLessThanOrEqual(m.inner[0]);
  expect(m.ok[3], `${what}: «موافق» ends on screen (${m.ok[3]} of ${m.inner[1]})`).toBeLessThanOrEqual(m.inner[1]);
  expect(m.scrollable, `${what}: given a scroll of its own (overflow auto or scroll)`).toEqual([]);
  expect(m.holdsMore, `${what}: holds more than it shows`).toEqual([]);
  expect(m.out, `${what}: not whole on screen, or under the bar`).toEqual([]);
  expect(m.over, `${what}: one on another`).toEqual([]);
  expect(m.under, `${what}: a preference's arrow, or its dot, under a measurement's box`).toEqual([]);
  expect(m.crossed, `${what}: a preference's arrow under another's card`).toEqual([]);
  expect(m.bare, `${what}: a card with no drawing of its option`).toEqual([]);
  expect(m.aside, `${what}: a card's drawing not on the thobe's side of it, or not whole in it`).toEqual([]);
  // A card is 150px at the most, and with its drawing while it is 100 or more.
  expect(m.cardWidths[1], `${what}: a card wider than 150`).toBeLessThanOrEqual(150);
  expect(m.short, `${what}: a field under 44px`).toEqual([]);
  expect(m.under14, `${what}: text under 14px`).toEqual([]);
  return m;
}

const viewTab = (piece: Locator, view: typeof VIEWS[number]) =>
  piece.locator('[data-measure-views]').getByRole('tab', { name: view === 'بيانات' ? /^بيانات(\s*\(|$)/ : new RegExp(`^${view}`) });
const field = (piece: Locator, key: string) => piece.locator(`[data-measure-fields] #mfit-${key}`);

async function openPiece(page: Page, who: 'thobe' | 'womens' = 'thobe') {
  if (who === 'thobe') await signIn(page, 'owner'); else await signInAs(page, WOMENS.ownerEmail);
  await page.goto(`/orders/new?from=orders&customerId=${who === 'thobe' ? CUSTOMER.id : WOMENS.customer.id}`, { waitUntil: 'domcontentloaded' });
  const form = page.locator('[data-tailoring-order-form]');
  await expect(form.locator('[data-order-row]').first()).toBeVisible({ timeout: 20_000 });
  await form.locator('#order-item-0-measure').click();
  const piece = page.getByRole('region', { name: /^المقاسات والتفضيلات: / });
  await expect(piece).toBeVisible();
  await expect(form).toBeHidden();
  // The views' switch is drawn once the shop's template is read.
  await expect(viewTab(piece, 'بيانات')).toBeVisible();
  await page.waitForTimeout(400);
  return { form, piece };
}

/**
 * The three views one after the other, each by the page's measure: every one of the `count` measurements is
 * shown whole -- all at once when `pages` is 1, else a page at a time by the two buttons of the box's top
 * line. Back on the shop's default at the end.
 */
async function everyView(page: Page, piece: Locator, what: string, count: number, pages: 1 | 2 | 'any') {
  await expect(piece.locator('[data-measure-views] [role="tab"]'), 'the three views\' buttons').toHaveCount(3);
  await expect(viewTab(piece, 'بيانات ورسم'), 'the shop\'s default is the one opened').toHaveAttribute('aria-selected', 'true');
  // A thobe on a computer has its preferences in a side column -- but in «رسومي», where they are around the measurements' own thobe.
  const side = piece.locator('[data-measure-panel]');
  const sideColumn = page.viewportSize()!.width >= 900 && (await side.count()) > 0;
  for (const view of VIEWS) {
    await viewTab(piece, view).click();
    await expect(viewTab(piece, view)).toHaveAttribute('aria-selected', 'true');
    await expect(piece.locator('[data-measurement-view]')).toHaveAttribute('data-measurement-view', view === 'بيانات' ? 'data' : view === 'رسومي' ? 'figure' : 'data_drawing');
    await page.waitForTimeout(300);
    if (sideColumn) {
      await expect(side, `${what} «${view}»: the side column`).toHaveCount(view === 'رسومي' ? 0 : 1);
      await expect(piece.locator('[data-measure-fields] [data-figure-tools]'), `${what} «${view}»: the preferences' buttons in the box's top line`).toHaveCount(view === 'رسومي' ? 1 : 0);
      if (view === 'رسومي') {
        await expect(piece.locator('[data-measure-fields] [data-mark]'), 'no scissors marks: pressing a part of the thobe opens it').toHaveCount(0);
        await expect(piece.getByRole('button', { name: 'إضافات وتطريز' })).toBeVisible();
      }
    }
    const first = await expectFits(page, `${what} «${view}»`);
    if (pages !== 'any') expect(first.pages, `${what} «${view}»: the measurements are shown in ${pages} go(es)`).toBe(pages);
    const pager = piece.locator('[data-fit-pager] button');
    await expect(pager, `${what} «${view}»: the two buttons are there only when the screen cannot hold them all`).toHaveCount(first.pages > 1 ? first.pages : 0);
    let seen = first.fields;
    for (let i = 1; i < first.pages; i++) {
      await pager.nth(i).click();
      await expect(pager.nth(i)).toHaveAttribute('aria-pressed', 'true');
      await page.waitForTimeout(200);
      seen += (await expectFits(page, `${what} «${view}», ${await pager.nth(i).textContent()}`)).fields;
    }
    expect(seen, `${what} «${view}»: no measurement is dropped`).toBe(count);
    if (first.pages > 1) await pager.first().click();
  }
  await viewTab(piece, 'بيانات ورسم').click();
}

/** The cards of what is chosen: each chosen one has its card, or is counted behind «+العدد تفضيلات». */
async function expectPrefs(page: Page, what: string, chosen: number) {
  const m = await expectFits(page, what);
  expect(m.chosen, `${what}: the heading counts what is chosen`).toBe(chosen);
  expect(m.cards + m.more, `${what}: every chosen one has a card, or is behind the button`).toBe(chosen);
  expect(m.cards, `${what}: cards beside the thobe`).toBeGreaterThan(0);
  return m;
}

for (const [width, height] of FIT_SIZES) {
  test(`${width}x${height}: a piece's three views and its preferences, nothing scrolling`, async ({ browser }) => {
    test.setTimeout(180_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const { piece } = await openPiece(page);
    const wide = width >= 900;
    const tab = (name: 'measures' | 'figure' | 'extras') => piece.locator(`[data-measure-tabs] [data-tab="${name}"]`);
    const thobe = piece.locator('[data-measure-thobe]');
    const extras = piece.getByRole('textbox', { name: 'إضافات أخرى' });
    // The old header of the views is not on this page; the top line names the piece.
    await expect(piece.getByText('محدد المقاسات البصري')).toHaveCount(0);
    await expect(piece.locator('[data-order-top] h2')).toHaveText('ثوب 1');

    if (wide) {
      // A computer: the views, the piece's thobe with what is chosen, and the extras together.
      await expect(piece.locator('[data-measure-tabs]')).toHaveCount(0);
      await expect(viewTab(piece, 'بيانات ورسم')).toContainText('(الافتراضي)');
      await expect(thobe).toBeVisible();
      await expect(extras).toBeVisible();
      await expect(piece.getByRole('textbox', { name: 'التطريز' })).toBeVisible();
      // Nine measurements are on screen together at every size: no pager.
      await everyView(page, piece, 'side by side', 9, 1);
    } else {
      // A phone or an iPad upright: a tab each.
      await expect(tab('measures')).toHaveAttribute('aria-pressed', 'true');
      await everyView(page, piece, '«المقاسات»', 9, 1);
      await tab('figure').click();
      await expect(thobe).toBeVisible();
      await expectFits(page, '«التفضيلات»');
      await tab('extras').click();
      await expect(extras).toBeVisible();
      await expectFits(page, '«إضافات»');
      await tab('figure').click();
    }
    await expect(piece.getByRole('button', { name: 'موافق' })).toBeVisible();
    await expect(piece.locator('[data-measure-fabric]')).toContainText('القماش');

    // A part of the thobe pressed: its window, as before; the page under it has not moved.
    await piece.locator('[data-measure-thobe] [data-zone="neck"]').first().dispatchEvent('click');
    const neck = page.getByRole('dialog', { name: 'تفضيلات الرقبة' });
    await expect(neck).toBeVisible();
    await neck.getByRole('button', { name: 'تم', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // The whole list: a window too.
    await piece.getByRole('button', { name: 'عرض كل الخيارات' }).first().click();
    const all = page.getByRole('dialog', { name: 'تفضيلات هذي القطعة' });
    await expect(all.locator('button[aria-pressed="true"]').first()).toBeVisible();
    await expectNoPageScroll(page, 'with the whole list open');
    await all.getByRole('button', { name: 'تم', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expectFits(page, 'after the windows');
    await page.context().close();
  });

  test(`${width}x${height}: a women's piece -- the dress's three views, nothing scrolling`, async ({ browser }) => {
    test.setTimeout(180_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const { piece } = await openPiece(page, 'womens');
    await everyView(page, piece, 'the dress', 10, 'any');
    // The dress has no parts to press and no extras: the measurements take the page.
    await expect(piece.locator('[data-measure-panel]')).toHaveCount(0);
    await expect(piece.getByRole('button', { name: 'موافق' })).toBeVisible();
    await page.context().close();
  });
}

const OTHERS = ['sleeveCuff', 'sleeveTopWidth', 'sleeveHem', 'cuffWidth', 'waist', 'bottomHem', 'neckFold'];
async function turnOthersOn() {
  const { error } = await db().from('tenant_measurement_fields').upsert(
    OTHERS.map((field_key, i) => ({ tenant_id: SHOP.tenantId, set_key: 'thobe', field_key, kind: 'builtin', hidden: false, sort: 10 + i, column_side: i < 4 ? 'start' : 'end' })),
    { onConflict: 'tenant_id,set_key,field_key' },
  );
  expect(error, 'the others are turned on').toBeNull();
}
const turnOthersOff = async () => { await db().from('tenant_measurement_fields').delete().eq('tenant_id', SHOP.tenantId).eq('set_key', 'thobe').in('field_key', OTHERS); };

const ALL = {
  collarType: 'classic', collarTip: 'round', collarPadding: 'hard', pocketShape: 'flap', pocketType: 'visible',
  cuffStyle: 'button', cuffType: 'round', jabzorShape: 'square', closureType: 'zipper', closureVisibility: 'visible',
  chestStyle: 'pleated', shoulderStyle: 'padded', cuttingType: 'saudi',
};
const SIX = { collarType: 'classic', collarPadding: 'hard', pocketShape: 'flap', closureType: 'zipper', cuffType: 'round', cuttingType: 'saudi' };
const BODY = { length: 145, shoulder: 46, chest: 104, sleeve: 62, neck: 40 };

/**
 * «رسومي» on a computer with `count` preferences chosen (the update of 8 December, phase 3-أ): no side column;
 * a card for each around the measurements' own thobe (or behind «+العدد تفضيلات»), none on a measurement's box,
 * no arrow under one -- on every page of the measurements. Back on the shop's default at the end.
 */
async function expectAround(page: Page, piece: Locator, what: string, count: number, measurements: number) {
  await viewTab(piece, 'رسومي').click();
  await expect(piece.locator('[data-measurement-view]')).toHaveAttribute('data-measurement-view', 'figure');
  await page.waitForTimeout(300);
  await expect(piece.locator('[data-measure-panel]'), `${what}: no preferences box beside the measurements`).toHaveCount(0);
  await expect(piece.locator('[data-measure-fields] [data-prefs-count]')).toHaveText(`التفضيلات (${count})`);
  const first = await expectPrefs(page, what, count);
  expect(first.around, `${what}: the cards are in the measurements' box`).toBe(first.cards);
  // seen-pref-shape-cards-task.md: around the thobe a card is 150px, narrowed by steps to 118 before the thobe is drawn smaller.
  if (first.cards) expect(first.cardWidths[0], `${what}: a card around the thobe narrower than 118`).toBeGreaterThanOrEqual(118);
  const pager = piece.locator('[data-fit-pager] button');
  let seen = first.fields;
  for (let i = 1; i < first.pages; i++) {
    await pager.nth(i).click();
    await expect(pager.nth(i)).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(200);
    seen += (await expectPrefs(page, `${what}, ${await pager.nth(i).textContent()}`, count)).fields;
  }
  expect(seen, `${what}: no measurement is dropped`).toBe(measurements);
  if (first.pages > 1) await pager.first().click();
  // What was typed in a measurement stays when a part's window is opened and closed over it.
  const chest = field(piece, 'chest');
  const typed = (await chest.inputValue()) === '43' ? '44' : '43';
  await chest.fill(typed);
  // Pressing a part of the thobe opens its preferences (the scissors marks are gone here).
  await piece.locator('[data-measure-fields] [data-zone="neck"]').first().dispatchEvent('click');
  const neck = page.getByRole('dialog', { name: 'تفضيلات الرقبة' });
  await expect(neck).toBeVisible();
  await neck.getByRole('button', { name: 'تم', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(field(piece, 'chest')).toHaveValue(typed);
  await viewTab(piece, 'بيانات ورسم').click();
  return first;
}

// The seven others are off until the shop turns them on in its template: with them on, sixteen measurements in each view.
test.describe('the shop turned the other measurements on', () => {
  test.beforeEach(turnOthersOn);
  test.afterEach(turnOthersOff);

  // A computer holds the sixteen at once; a phone shows them nine, then seven («1 إلى 9» and «10 إلى 16»).
  for (const [width, height, pages] of [[1920, 969, 1], [1366, 657, 1], [1024, 704, 1], [820, 1100, 1], [390, 750, 2], [360, 640, 2]] as const) {
    test(`${width}x${height}: sixteen measurements in each of the three views, nothing scrolling`, async ({ browser }) => {
      test.setTimeout(180_000);
      const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
      const { piece } = await openPiece(page);
      await everyView(page, piece, 'sixteen', 16, pages);
      if (pages === 2) {
        await expect(piece.locator('[data-fit-pager] button')).toHaveText(['1 إلى 9', '10 إلى 16']);
        // Enter on the ninth goes on to the tenth: the page follows the field.
        await viewTab(piece, 'بيانات').click();
        await piece.locator('[data-measure-fields] input').nth(8).press('Enter');
        await expect(piece.locator('[data-fit-pager] button').nth(1)).toHaveAttribute('aria-pressed', 'true');
        await expect(piece.locator('[data-measure-fields] input').first()).toBeFocused();
        await expectFits(page, 'sixteen, after Enter on the ninth');
      }
      await page.context().close();
    });
  }
});

// What is chosen on the piece: a card for each beside its thobe, with six and with thirteen of them.
test.describe('six and thirteen preferences beside the thobe', () => {
  let stored: unknown;
  test.beforeAll(async () => { stored = (await db().from('customers').select('measurements').eq('id', CUSTOMER.id).single()).data?.measurements ?? null; });
  test.afterAll(async () => { await db().from('customers').update({ measurements: stored }).eq('id', CUSTOMER.id); });

  for (const [width, height] of [[1920, 969], [1536, 730], [1366, 657], [1280, 609], [1024, 704], [390, 750], [360, 640]] as const) {
    test(`${width}x${height}: every card in its column, none on another nor on the thobe`, async ({ browser }) => {
      test.setTimeout(240_000);
      for (const [chosen, count] of [[SIX, 6], [ALL, 13]] as const) {
        const { error } = await db().from('customers').update({ measurements: { ...BODY, ...chosen } }).eq('id', CUSTOMER.id);
        expect(error, 'the customer\'s preferences are set').toBeNull();
        const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
        const { piece } = await openPiece(page);
        if (width < 900) await piece.locator('[data-measure-tabs] [data-tab="figure"]').click();
        await expect(piece.locator('[data-prefs-count]')).toHaveText(`تفضيلات هذي القطعة (${count})`);
        const m = await expectPrefs(page, `${count} preferences`, count);
        // Six always have their cards; thirteen may leave some behind the button on a short screen, and it opens them all.
        if (count === 6) expect(m.more, 'six: all six have a card').toBe(0);
        // «رسومي» on a computer: the same cards, around the thobe the nine measurements are typed on.
        if (width >= 900) {
          const figure = await expectAround(page, piece, `«رسومي», nine measurements, ${count} preferences`, count, 9);
          expect(figure.pages, 'nine measurements are on screen together').toBe(1);
          if (count === 6) expect(figure.more, '«رسومي», six: all six have a card').toBe(0);
        }
        if (m.more > 0) {
          await piece.locator('[data-prefs-more]').click();
          await expect(page.getByRole('dialog', { name: 'تفضيلات هذي القطعة' })).toBeVisible();
          await expectNoPageScroll(page, 'the whole list open from «+العدد تفضيلات»');
        } else {
          // A card pressed opens its part's window.
          await piece.locator('[data-callout="collarType"]').click();
          await expect(page.getByRole('dialog', { name: 'تفضيلات الرقبة' })).toBeVisible();
        }
        await page.context().close();
      }
    });
  }
});

// Phase 4 of the update: sixteen measurements with six and with thirteen preferences, on the five computers' windows.
test.describe('«رسومي» on a computer: sixteen measurements with the preferences around the thobe', () => {
  let stored: unknown;
  test.beforeAll(async () => { stored = (await db().from('customers').select('measurements').eq('id', CUSTOMER.id).single()).data?.measurements ?? null; });
  test.afterAll(async () => { await db().from('customers').update({ measurements: stored }).eq('id', CUSTOMER.id); });
  test.beforeEach(turnOthersOn);
  test.afterEach(turnOthersOff);

  for (const [width, height] of [[1920, 969], [1536, 730], [1366, 657], [1280, 609], [1024, 704]] as const) {
    test(`${width}x${height}: no card on a measurement's box and no arrow under one, with six and with thirteen`, async ({ browser }) => {
      test.setTimeout(240_000);
      for (const [chosen, count] of [[SIX, 6], [ALL, 13]] as const) {
        const { error } = await db().from('customers').update({ measurements: { ...BODY, ...chosen } }).eq('id', CUSTOMER.id);
        expect(error, 'the customer\'s preferences are set').toBeNull();
        const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
        const { piece } = await openPiece(page);
        const figure = await expectAround(page, piece, `«رسومي», sixteen measurements, ${count} preferences`, count, 16);
        // The two buttons only when the thobe cannot hold the sixteen clear of the arrows.
        await viewTab(piece, 'رسومي').click();
        await expect(piece.locator('[data-fit-pager] button')).toHaveCount(figure.pages > 1 ? figure.pages : 0);
        // «إضافات وتطريز»: the two fields in a small box, the page under it not moving.
        await piece.getByRole('button', { name: 'إضافات وتطريز' }).click();
        const extras = page.getByRole('dialog', { name: 'إضافات وتطريز' });
        await extras.getByRole('textbox', { name: 'إضافات أخرى' }).fill('جيب جوال');
        await expect(extras.getByRole('textbox', { name: 'التطريز' })).toBeVisible();
        await expectNoPageScroll(page, 'with «إضافات وتطريز» open');
        await extras.getByRole('button', { name: 'تم', exact: true }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        // The same text is the side column's field in another view.
        await viewTab(piece, 'بيانات').click();
        await expect(piece.getByRole('textbox', { name: 'إضافات أخرى' })).toHaveValue('جيب جوال');
        await page.context().close();
      }
    });
  }
});

// What the shop chose is kept: the first view is its default, and «اجعله الافتراضي» writes it.
test.describe('the shop\'s default view', () => {
  const settings = () => db().from('tenant_measurement_settings').select('default_view').eq('tenant_id', SHOP.tenantId).maybeSingle();
  test.afterEach(async () => { await db().from('tenant_measurement_settings').delete().eq('tenant_id', SHOP.tenantId); });

  test('«اجعله الافتراضي» on a piece\'s page saves the view, and the next piece opens on it', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1366, height: 657 });
    const { form, piece } = await openPiece(page);
    // On the default itself there is nothing to make the default.
    await expect(piece.getByRole('button', { name: 'اجعله الافتراضي' })).toHaveCount(0);
    await viewTab(piece, 'رسومي').click();
    await expectFits(page, '«رسومي» with «اجعله الافتراضي» beside the switch');
    await piece.getByRole('button', { name: 'اجعله الافتراضي' }).click();
    await expect(viewTab(piece, 'رسومي')).toContainText('(الافتراضي)');
    await expect.poll(async () => (await settings()).data?.default_view, { message: 'the shop\'s default is saved' }).toBe('figure');
    // Nothing of the piece changed: «إلغاء» goes straight back, and the piece opens on the new default.
    await piece.getByRole('button', { name: 'إلغاء', exact: true }).click();
    await expect(form).toBeVisible();
    await form.locator('#order-item-0-measure').click();
    await expect(viewTab(piece, 'رسومي')).toHaveAttribute('aria-selected', 'true');
  });
});

// seen-measure-guard-task.md, phase 4: four unusual measurements, each marked in its own field (amber, ⚠ inside it) and
// counted in the box's top line -- in the three views, nothing more to scroll and no field on another. Not saved.
for (const [width, height] of [[1366, 657], [390, 750]] as const) {
  test(`${width}x${height}: four unusual measurements marked, nothing scrolling`, async ({ browser }) => {
    test.setTimeout(180_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const { piece } = await openPiece(page);
    await viewTab(piece, 'بيانات').click();
    // Unusual whatever the customer has saved: a lost decimal point (three) and a cm figure in an inch shop.
    for (const [key, typed] of [['length', '300'], ['chest', '445'], ['neck', '38'], ['cuffLength', '30']] as const) {
      await field(piece, key).fill(typed);
      await field(piece, key).blur();
    }
    await expect(piece.locator('[data-guard-status="4"]'), 'the four counted beside the unit').toBeVisible();
    await expect(piece.locator('[data-measure-fields] [data-guard-mark]')).toHaveCount(4);
    for (const view of VIEWS) {
      await viewTab(piece, view).click();
      await page.waitForTimeout(300);
      await expectFits(page, `four unusual measurements «${view}»`);
      await expect(piece.locator('[data-guard-status="4"]')).toBeVisible();
    }
    await page.context().close();
  });
}

// A measurement and its note typed on a piece's page are saved on the customer as before, whichever view they were typed in.
test('a measurement and its note typed in «بيانات» are there in the other views, and «موافق» saves them on the customer', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 657 });
  const saved = async () => ((await db().from('customers').select('measurements').eq('id', CUSTOMER.id).single()).data?.measurements ?? {}) as Record<string, unknown>;
  const stored = (await db().from('customers').select('measurements').eq('id', CUSTOMER.id).single()).data?.measurements ?? null;
  const before = await saved();
  try {
    const { form, piece } = await openPiece(page);
    await viewTab(piece, 'بيانات').click();
    const chest = field(piece, 'chest');
    // Not what is there already, in whichever unit the shop measures.
    const typed = (await chest.inputValue()) === '43' ? '44' : '43';
    await chest.fill(typed);
    // The note is behind the icon beside the field: a small box over it, the page not moving.
    await expect(piece.locator('[data-measure-fields] textarea'), 'no note line under the fields').toHaveCount(0);
    const icon = piece.locator('[data-measure-fields] [data-field="chest"] [data-note-button]');
    await icon.click();
    const note = page.getByRole('dialog', { name: 'ملاحظة: وسع الصدر' });
    await expect(note).toBeVisible();
    const noteBox = (await note.boundingBox())!;
    expect(noteBox.x >= 0 && noteBox.y >= 0 && noteBox.x + noteBox.width <= 1366 && noteBox.y + noteBox.height <= 657, 'the note\'s box is whole on screen').toBe(true);
    await expectNoPageScroll(page, 'with a note\'s box open');
    await note.getByRole('textbox').fill('واسع شوي');
    await note.getByRole('button', { name: 'تم', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(icon, 'the icon is coloured when the measurement has a note').toHaveAttribute('data-has-note', '');
    await expect(icon, 'the note is read on hover').toHaveAttribute('title', 'واسع شوي');
    for (const view of ['بيانات ورسم', 'رسومي'] as const) {
      await viewTab(piece, view).click();
      await expect(field(piece, 'chest')).toHaveValue(typed);
    }
    // On the drawing the box being typed in opens in place, with the page's 48px field and the note's icon.
    await field(piece, 'chest').focus();
    const open = piece.locator('[data-figure-chip][data-field="chest"]');
    await expect(open).toHaveAttribute('data-open', '');
    await expect(open.locator('[data-note-button]')).toHaveAttribute('data-has-note', '');
    expect((await field(piece, 'chest').boundingBox())!.height, 'the open field is 48px').toBe(48);
    await expectNoPageScroll(page, 'with a box open on the drawing');
    await piece.getByRole('button', { name: 'موافق' }).click();
    await expect(form).toBeVisible({ timeout: 20_000 });
    const after = await saved();
    // The one measurement and its note changed; the rest of what the customer had is as it was.
    const { chest: was, fieldNotes: notesBefore, ...restBefore } = before; const { chest: now, fieldNotes: notesAfter, ...restAfter } = after;
    expect(now, 'the typed measurement is saved').not.toEqual(was);
    expect(restAfter).toEqual(restBefore);
    expect(notesAfter, 'the note is saved where it always was').toEqual({ ...(notesBefore as object | undefined), chest: 'واسع شوي' });
  } finally {
    await db().from('customers').update({ measurements: stored }).eq('id', CUSTOMER.id);
  }
});

// The keyboard: Esc is a step back -- a window first, then the page.
test('Esc closes a window, then goes back to the order', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  const { form, piece } = await openPiece(page);
  await piece.locator('[data-zone="neck"]').first().dispatchEvent('click');
  await expect(page.getByRole('dialog', { name: 'تفضيلات الرقبة' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(piece, 'Esc closed the window only').toBeVisible();
  // A note's box is a window too: Esc closes it, and the page stays.
  await piece.locator('[data-measure-fields] [data-note-button]').first().click();
  await expect(page.locator('[data-note-popover]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-note-popover]')).toHaveCount(0);
  await expect(piece, 'Esc closed the note only').toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form, 'Esc with nothing open: back to the order').toBeVisible();
  await expect(piece).toBeHidden();
  await expect(form.locator('#order-item-0-measure')).toBeFocused();
});
