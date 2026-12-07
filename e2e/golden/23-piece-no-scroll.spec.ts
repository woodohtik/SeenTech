import { expect, test, type Page } from '@playwright/test';
import { CUSTOMER } from './fixtures';
import { FIT_SIZES, expectNoPageScroll } from './fitGuard';
import { signIn } from './helpers';

// seen-quick-start-and-no-scroll-order-task.md, phases 4 and 5: a piece's «المقاسات والتفضيلات»
// is the window's height at the task's eight sizes. The page scrolls neither way; the measurements,
// the thobe with its parts and the extras are all reached without a scroll (side by side on a
// computer, a tab each under 900px); the bar is on the bottom edge; and the whole list of options
// is a window, not more page.
const ORDER_URL = `/orders/new?from=orders&customerId=${CUSTOMER.id}`;

type Fit = { inner: number; bar: [number, number]; ok: [number, number]; panel: [number, number] | null; grid: [number, number] | null; fields: number; out: string[]; under14: string[] };
const fit = (page: Page) => page.evaluate((): Fit => {
  const piece = document.querySelector('[data-order-line-page]')!;
  const shown = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const box = (e: Element): [number, number] => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; };
  const span = (e: HTMLElement | null): [number, number] | null => (e && e.clientHeight ? [e.scrollHeight, e.clientHeight] : null);
  const bar = piece.querySelector('[data-order-actions]')!;
  const barTop = bar.getBoundingClientRect().top;
  // What is typed in or pressed: on screen, above the bar.
  const controls = [...piece.querySelectorAll('input, [data-part], [data-measure-tabs] button, [data-measure-tiers] button')].filter(shown).filter((e) => !bar.contains(e));
  const out = controls.filter((e) => { const r = e.getBoundingClientRect(); return r.top < -1 || r.bottom > barTop + 1 || r.left < -1 || r.right > innerWidth + 1; })
    .map((e) => e.id || e.getAttribute('data-part') || e.textContent!.trim().slice(0, 20));
  const under14 = [...piece.querySelectorAll('label, button, p, span, input')].filter(shown)
    .filter((e) => (e.textContent || '').trim() && e.children.length === 0 && parseFloat(getComputedStyle(e).fontSize) < 14)
    .map((e) => `${e.textContent!.trim().slice(0, 16)} ${getComputedStyle(e).fontSize}`);
  return {
    inner: innerHeight, bar: box(bar), ok: box(bar.querySelector('button:last-of-type')!),
    panel: span(piece.querySelector('[data-measure-panel]')), grid: span(piece.querySelector('[data-measure-grid-box]')),
    fields: [...piece.querySelectorAll('input[id^="mline-"]')].filter(shown).length, out, under14,
  };
});

async function expectFits(page: Page, what: string) {
  await expectNoPageScroll(page, what);
  const m = await fit(page);
  expect(Math.abs(m.inner - m.bar[1]), `${what}: the bar is on the bottom edge`).toBeLessThanOrEqual(1);
  expect(m.ok[1], `${what}: «موافق» ends on screen (${m.ok[1]} of ${m.inner})`).toBeLessThanOrEqual(m.inner);
  if (m.panel) expect(m.panel[0], `${what}: the panel holds more than it shows (${m.panel[0]} of ${m.panel[1]})`).toBeLessThanOrEqual(m.panel[1] + 1);
  if (m.grid) expect(m.grid[0], `${what}: the measurements leave their box (${m.grid[0]} of ${m.grid[1]})`).toBeLessThanOrEqual(m.grid[1] + 1);
  expect(m.out, `${what}: off the screen or under the bar`).toEqual([]);
  expect(m.under14, `${what}: text under 14px`).toEqual([]);
  return m;
}

async function openPiece(page: Page) {
  await signIn(page, 'owner');
  await page.goto(ORDER_URL, { waitUntil: 'domcontentloaded' });
  const form = page.locator('[data-tailoring-order-form]');
  await expect(form.locator('[data-order-row]').first()).toBeVisible({ timeout: 20_000 });
  await form.locator('#order-item-0-measure').click();
  const piece = page.getByRole('region', { name: 'المقاسات والتفضيلات: ثوب 1' });
  await expect(piece).toBeVisible();
  await expect(form).toBeHidden();
  // The page measures its boxes once drawn: the measurements are in place a frame later.
  await expect(piece.locator('input[id^="mline-"]').first()).toBeVisible();
  await page.waitForTimeout(400);
  return { form, piece };
}

for (const [width, height] of FIT_SIZES) {
  test(`${width}x${height}: a piece's measurements and preferences fit the window`, async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const { piece } = await openPiece(page);
    const wide = width >= 900;
    const tab = (name: 'measures' | 'figure' | 'extras') => piece.locator(`[data-measure-tabs] [data-tab="${name}"]`);
    const thobe = piece.locator('[data-measure-thobe], [data-measure-board]').first();
    const extras = piece.getByRole('textbox', { name: 'إضافات أخرى' });

    // Every group of measurements (one, or «الأساسية» then «الإضافية») fits without a scroll, and no measurement is dropped.
    const everyGroup = async (what: string) => {
      const tiers = piece.locator('[data-measure-tiers] button');
      const groups = await tiers.count();
      let fields = 0;
      for (let i = 0; i < Math.max(1, groups); i++) {
        if (groups) await tiers.nth(i).click();
        fields += (await expectFits(page, `${what}${groups ? `, group ${i + 1}` : ''}`)).fields;
      }
      if (groups) await tiers.first().click();
      return fields;
    };

    if (wide) {
      // A computer: the drawing, the measurements, the parts and the extras together.
      await expect(piece.locator('[data-measure-tabs]')).toHaveCount(0);
      await expect(thobe).toBeVisible();
      await expect(piece.locator('[data-part]')).toHaveCount(5);
      await expect(extras).toBeVisible();
      await expect(piece.getByRole('textbox', { name: 'التطريز' })).toBeVisible();
      expect(await everyGroup('side by side'), 'the measurements are on screen').toBeGreaterThanOrEqual(9);
    } else {
      // A phone or an iPad upright: a tab each, every one the window's height.
      await expect(tab('measures')).toHaveAttribute('aria-pressed', 'true');
      await expect(thobe).toBeHidden();
      expect(await everyGroup('«المقاسات»'), 'the measurements are on screen').toBeGreaterThanOrEqual(9);
      await tab('figure').click();
      await expect(thobe).toBeVisible();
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
}

// Phase 5, the keyboard: Esc is a step back -- a window first, then the page; Enter walks the measurements.
test('Esc closes a window, then goes back to the order; Enter moves to the next measurement', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  const { form, piece } = await openPiece(page);
  const inputs = piece.locator('input[id^="mline-"]');
  await inputs.first().focus();
  await page.keyboard.press('Enter');
  await expect(inputs.nth(1)).toBeFocused();
  // Focus can be seen: the field in focus is drawn differently from the one beside it.
  const look = (i: number) => inputs.nth(i).evaluate((e) => { const s = getComputedStyle(e); return `${s.borderColor} ${s.boxShadow} ${s.outlineStyle}`; });
  expect(await look(1), 'the focused field shows it').not.toBe(await look(2));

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
