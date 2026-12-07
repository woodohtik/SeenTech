import { expect, test, type Locator, type Page } from '@playwright/test';
import { db } from './db';
import { CUSTOMER, SHOP } from './fixtures';
import { FIT_SIZES, expectNoPageScroll } from './fitGuard';
import { signIn, signInAs } from './helpers';
import { VERTICAL_SHOPS } from './verticals/shops';

// seen-piece-measure-views-restore-task.md: a piece's «المقاسات والتفضيلات» shows the shop's three
// views -- «بيانات», «رسومي», «بيانات ورسم» -- by the customer page's own component, in a page that is
// the window's height at the eight sizes of seen-quick-start-and-no-scroll-order-task.md.
// The page scrolls neither way and «موافق» is whole on screen; a view taller than its box (the views
// keep the size they have on the customer's page -- the founder's decision of 8 December) scrolls
// inside that box only, every field reached by it, none on another, nothing wider than the box.
const WOMENS = VERTICAL_SHOPS.find((s) => s.vertical === 'womens_tailoring')!;
const VIEWS = ['بيانات', 'رسومي', 'بيانات ورسم'] as const;

type Fit = {
  inner: [number, number]; bar: number; ok: [number, number, number, number];
  box: [number, number, number, number] | null; panel: [number, number] | null;
  tabs: number; fields: number; out: string[]; over: string[]; under14: string[];
};
const fit = (page: Page) => page.evaluate((): Fit => {
  const piece = document.querySelector('[data-order-line-page]')!;
  const shown = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const name = (e: Element) => e.id || e.getAttribute('aria-label') || e.getAttribute('data-part') || (e.textContent || '').trim().slice(0, 20);
  const bar = piece.querySelector('[data-order-actions]')!;
  const barBox = bar.getBoundingClientRect();
  const ok = bar.querySelector('button:last-of-type')!.getBoundingClientRect();
  const box = piece.querySelector<HTMLElement>('[data-measure-fields]');
  const panel = piece.querySelector<HTMLElement>('[data-measure-panel]');
  const out: string[] = []; const over: string[] = [];
  let fields = 0;
  if (box && shown(box)) {
    // Each field and each of the views' buttons is reached by the box's own scroll, and is then whole inside it.
    const controls = [...box.querySelectorAll('input, [role="tab"], [data-figure-layout="phone"] button[aria-pressed]')].filter(shown);
    for (const c of controls) {
      const b = box.getBoundingClientRect();
      let r = c.getBoundingClientRect();
      box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
      r = c.getBoundingClientRect();
      if (r.top < b.top - 1 || r.bottom > b.bottom + 1 || r.left < b.left - 1 || r.right > b.right + 1 || r.bottom > barBox.top + 1) out.push(name(c));
    }
    box.scrollTop = 0;
    // No field on another: the inputs, and the boxes on the «رسومي» thobe.
    for (const group of [[...box.querySelectorAll('input')], [...box.querySelectorAll('[data-figure-chip]')]]) {
      const rects = group.filter(shown).map((e) => ({ n: name(e), r: e.getBoundingClientRect() }));
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i].r; const z = rects[j].r;
        if (a.left < z.right - 1 && z.left < a.right - 1 && a.top < z.bottom - 1 && z.top < a.bottom - 1) over.push(`${rects[i].n} / ${rects[j].n}`);
      }
    }
    fields = Math.max(
      [...box.querySelectorAll('input[inputmode="decimal"]')].filter(shown).length,
      [...box.querySelectorAll('[data-figure-layout="phone"] button[aria-pressed]')].filter(shown).length,
    );
  }
  // The side column: its parts and its two fields on screen, above the bar.
  const side = panel && shown(panel) ? [...panel.querySelectorAll('input, [data-part]')].filter(shown) : [];
  for (const c of side) { const r = c.getBoundingClientRect(); if (r.top < -1 || r.bottom > barBox.top + 1 || r.left < -1 || r.right > innerWidth + 1) out.push(name(c)); }
  const under14 = [...piece.querySelectorAll('label, button, p, span, input')].filter(shown)
    .filter((e) => (e.textContent || '').trim() && e.children.length === 0 && parseFloat(getComputedStyle(e).fontSize) < 14)
    .map((e) => `${e.textContent!.trim().slice(0, 16)} ${getComputedStyle(e).fontSize}`);
  return {
    inner: [innerWidth, innerHeight], bar: Math.round(barBox.bottom),
    ok: [Math.round(ok.left), Math.round(ok.top), Math.round(ok.right), Math.round(ok.bottom)],
    box: box && shown(box) ? [box.scrollHeight, box.clientHeight, box.scrollWidth, box.clientWidth] : null,
    panel: panel && shown(panel) && panel.clientHeight ? [panel.scrollHeight, panel.clientHeight] : null,
    tabs: box ? [...box.querySelectorAll('[role="tab"]')].filter(shown).length : 0,
    fields, out, over, under14: [...new Set(under14)],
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
  if (m.box) expect(m.box[2], `${what}: the view is wider than its box (${m.box[2]} of ${m.box[3]})`).toBeLessThanOrEqual(m.box[3] + 1);
  if (m.panel) expect(m.panel[0], `${what}: the side column holds more than it shows (${m.panel[0]} of ${m.panel[1]})`).toBeLessThanOrEqual(m.panel[1] + 1);
  expect(m.out, `${what}: not reached, off the screen or under the bar`).toEqual([]);
  expect(m.over, `${what}: a field on another`).toEqual([]);
  expect(m.under14, `${what}: text under 14px`).toEqual([]);
  return m;
}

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

const viewTab = (piece: Locator, view: typeof VIEWS[number]) =>
  piece.locator('[data-measure-fields]').getByRole('tab', { name: view === 'بيانات' ? /^بيانات(\s*\(|$)/ : new RegExp(`^${view}`) });

/** The three views one after the other, each by the page's measure; back on the shop's default at the end. */
async function everyView(page: Page, piece: Locator, what: string, least: number) {
  await expect(piece.locator('[data-measure-fields] [role="tab"]'), 'the three views\' buttons').toHaveCount(3);
  await expect(viewTab(piece, 'بيانات ورسم'), 'the shop\'s default is the one opened').toHaveAttribute('aria-selected', 'true');
  await expect(viewTab(piece, 'بيانات ورسم')).toContainText('(الافتراضي)');
  for (const view of VIEWS) {
    await viewTab(piece, view).click();
    await expect(viewTab(piece, view)).toHaveAttribute('aria-selected', 'true');
    await page.waitForTimeout(300);
    const m = await expectFits(page, `${what} «${view}»`);
    expect(m.tabs, `${what} «${view}»: the views' buttons stay`).toBe(3);
    expect(m.fields, `${what} «${view}»: no measurement is dropped`).toBeGreaterThanOrEqual(least);
  }
  await viewTab(piece, 'بيانات ورسم').click();
}

for (const [width, height] of FIT_SIZES) {
  test(`${width}x${height}: a piece's three views and its preferences, the page never scrolling`, async ({ browser }) => {
    test.setTimeout(150_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const { piece } = await openPiece(page);
    const wide = width >= 900;
    const tab = (name: 'measures' | 'figure' | 'extras') => piece.locator(`[data-measure-tabs] [data-tab="${name}"]`);
    const ownThobe = piece.locator('[data-measure-thobe]');
    const extras = piece.getByRole('textbox', { name: 'إضافات أخرى' });

    if (wide) {
      // A computer: the views, the parts and the extras together.
      await expect(piece.locator('[data-measure-tabs]')).toHaveCount(0);
      await expect(piece.locator('[data-part]')).toHaveCount(5);
      await expect(extras).toBeVisible();
      await expect(piece.getByRole('textbox', { name: 'التطريز' })).toBeVisible();
      await everyView(page, piece, 'side by side', 9);
      // «بيانات» has no drawing: the piece brings its own small thobe; a view with a drawing uses its own.
      await viewTab(piece, 'بيانات').click();
      await expect(ownThobe).toBeVisible();
      await expectFits(page, '«بيانات» with the small thobe');
      await viewTab(piece, 'بيانات ورسم').click();
      await expect(ownThobe).toHaveCount(0);
    } else {
      // A phone or an iPad upright: a tab each, the views' switch inside «المقاسات».
      await expect(tab('measures')).toHaveAttribute('aria-pressed', 'true');
      await everyView(page, piece, '«المقاسات»', 9);
      await tab('figure').click();
      await expect(ownThobe).toBeVisible();
      await expect(piece.locator('[data-part]')).toHaveCount(5);
      await expectFits(page, '«التفضيلات»');
      await tab('extras').click();
      await expect(extras).toBeVisible();
      await expectFits(page, '«إضافات»');
      await tab('figure').click();
    }
    await expect(piece.getByRole('button', { name: 'موافق' })).toBeVisible();
    await expect(piece.locator('[data-measure-fabric]')).toContainText('القماش التقديري');

    // A part of the thobe pressed: its window, as before; the page under it has not moved.
    await piece.locator('[data-zone="neck"]').first().dispatchEvent('click');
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

  test(`${width}x${height}: a women's piece -- the dress's three views, the page never scrolling`, async ({ browser }) => {
    test.setTimeout(150_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const { piece } = await openPiece(page, 'womens');
    await everyView(page, piece, 'the dress', 10);
    // The dress has no parts to press and no extras: the measurements take the page.
    await expect(piece.locator('[data-measure-panel]')).toHaveCount(0);
    await expect(piece.getByRole('button', { name: 'موافق' })).toBeVisible();
    await page.context().close();
  });
}

// The seven others are off until the shop turns them on in its template: with them on, sixteen measurements in each view.
test.describe('the shop turned the other measurements on', () => {
  const OTHERS = ['sleeveCuff', 'sleeveTopWidth', 'sleeveHem', 'cuffWidth', 'waist', 'bottomHem', 'neckFold'];
  test.beforeEach(async () => {
    const { error } = await db().from('tenant_measurement_fields').upsert(
      OTHERS.map((field_key, i) => ({ tenant_id: SHOP.tenantId, set_key: 'thobe', field_key, kind: 'builtin', hidden: false, sort: 10 + i, column_side: i < 4 ? 'start' : 'end' })),
      { onConflict: 'tenant_id,set_key,field_key' },
    );
    expect(error, 'the others are turned on').toBeNull();
  });
  test.afterEach(async () => { await db().from('tenant_measurement_fields').delete().eq('tenant_id', SHOP.tenantId).eq('set_key', 'thobe').in('field_key', OTHERS); });

  for (const [width, height] of [[1366, 657], [390, 750]] as const) {
    test(`${width}x${height}: sixteen measurements in each of the three views, the page never scrolling`, async ({ browser }) => {
      test.setTimeout(150_000);
      const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
      const { piece } = await openPiece(page);
      await everyView(page, piece, 'sixteen', 16);
      await page.context().close();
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

// A measurement typed on a piece's page is saved on the customer as before, whichever view it was typed in.
test('a measurement typed in «بيانات» is there in «بيانات ورسم», and «موافق» saves it on the customer', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 657 });
  const saved = async () => ((await db().from('customers').select('measurements').eq('id', CUSTOMER.id).single()).data?.measurements ?? {}) as Record<string, unknown>;
  const stored = (await db().from('customers').select('measurements').eq('id', CUSTOMER.id).single()).data?.measurements ?? null;
  const before = await saved();
  try {
    const { form, piece } = await openPiece(page);
    await viewTab(piece, 'بيانات').click();
    const chest = piece.locator('[data-measure-fields] #mdata-chest');
    // Not what is there already, in whichever unit the shop measures.
    const typed = (await chest.inputValue()) === '43' ? '44' : '43';
    await chest.fill(typed);
    await viewTab(piece, 'بيانات ورسم').click();
    await expect(piece.locator('[data-measure-fields] #thobe-part-chest')).toHaveValue(typed);
    await piece.getByRole('button', { name: 'موافق' }).click();
    await expect(form).toBeVisible({ timeout: 20_000 });
    const after = await saved();
    // The one measurement changed; the rest of what the customer had is as it was.
    const { chest: was, ...restBefore } = before; const { chest: now, ...restAfter } = after;
    expect(now, 'the typed measurement is saved').not.toEqual(was);
    expect(restAfter).toEqual(restBefore);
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
  await page.keyboard.press('Escape');
  await expect(form, 'Esc with nothing open: back to the order').toBeVisible();
  await expect(piece).toBeHidden();
  await expect(form.locator('#order-item-0-measure')).toBeFocused();
});
