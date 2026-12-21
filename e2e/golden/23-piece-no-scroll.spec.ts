import { expect, test, type Page } from '@playwright/test';
import { db } from './db';
import { CUSTOMER, FABRIC, SHOP } from './fixtures';
import { expectNoPageScroll } from './fitGuard';
import { orderTab, signIn, signInAs } from './helpers';
import { ORDER_SIZES, VIEWS, expectEveryView, expectOrderFits, expectWholeOrderFits, measureField as field, viewTab } from './orderInlineGuard';
import { VERTICAL_SHOPS } from './verticals/shops';

// seen-order-measure-inline-task.md: the new order with its measurements and preferences on one page has no scroll at
// all -- not the page, not anything in it -- at the task's ten sizes, in the shop's three views, with nine and with
// sixteen measurements, six and thirteen preferences, four pieces and «نقدي + شبكة» showing; on a phone in each of its
// four tabs. What is asked of it is in orderInlineGuard.ts. Before it these were a page of the piece's own
// (seen-piece-measure-fit-screen-task.md), measured by this same file.
const WOMENS = VERTICAL_SHOPS.find((s) => s.vertical === 'womens_tailoring')!;

async function openOrder(page: Page, who: 'thobe' | 'womens' = 'thobe') {
  if (who === 'thobe') await signIn(page, 'owner'); else await signInAs(page, WOMENS.ownerEmail);
  await page.goto(`/orders/new?from=orders&customerId=${who === 'thobe' ? CUSTOMER.id : WOMENS.customer.id}`, { waitUntil: 'domcontentloaded' });
  const form = page.locator('[data-tailoring-order-form]');
  await expect(form.locator('[data-order-piece-card]').first()).toBeVisible({ timeout: 20_000 });
  // The customer's measurements read, and the views' switch drawn once the shop's template is.
  await orderTab(form, 'measures');
  await expect(form.locator('[data-order-measure-wait]')).toHaveCount(0, { timeout: 20_000 });
  await expect(viewTab(form, 'بيانات')).toBeVisible();
  await page.waitForTimeout(400);
  return form;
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


// Lower than the ten (1280x609) and between them (390x750): the older tasks' windows. At 1280x609 the payment's own
// column may scroll with «نقدي + شبكة» showing, as it did before; the save stays whole on screen.
const SIZES = [...ORDER_SIZES, [1280, 609], [390, 750]] as const;

test.describe('the whole order, with its measurements and preferences', () => {
  let stored: unknown;
  test.beforeAll(async () => { stored = (await db().from('customers').select('measurements').eq('id', CUSTOMER.id).single()).data?.measurements ?? null; });
  test.afterAll(async () => { await db().from('customers').update({ measurements: stored }).eq('id', CUSTOMER.id); });
  test.afterEach(turnOthersOff);

  for (const [width, height] of SIZES) {
    test(`${width}x${height}: nothing scrolls and nothing is off the screen, with nine measurements and with sixteen`, async ({ browser }) => {
      test.setTimeout(240_000);
      for (const [count, chosen, prefs] of [[9, SIX, 6], [16, ALL, 13]] as const) {
        const { error } = await db().from('customers').update({ measurements: { ...BODY, ...chosen } }).eq('id', CUSTOMER.id);
        expect(error, 'the customer\'s preferences are set').toBeNull();
        if (count === 16) await turnOthersOn();
        const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
        const form = await openOrder(page);
        await expectWholeOrderFits(page, form, `${width}x${height}, ${count} measurements`, { count, chosen: prefs });
        await page.context().close();
      }
    });
  }
});

for (const [width, height] of [[1366, 657], [1024, 768], [768, 1024], [390, 844], [360, 640]] as const) {
  test(`${width}x${height}: a women's order -- the dress's three views, nothing scrolling`, async ({ browser }) => {
    test.setTimeout(180_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const form = await openOrder(page, 'womens');
    await expectEveryView(page, form, 'the dress', 10, 'any');
    // The dress has no parts to press and no extras: no preferences' box, and no tab for them.
    await expect(form.locator('[data-measure-panel]')).toHaveCount(0);
    await expect(form.locator('[data-order-tabs] [data-tab="prefs"]')).toHaveCount(0);
    await page.context().close();
  });
}

test('a phone: sixteen in two goes, Enter on the ninth opens the tenth, and Enter saves no order', async ({ page }) => {
  test.setTimeout(120_000);
  const startedAt = new Date().toISOString();
  await turnOthersOn();
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    const form = await openOrder(page);
    await viewTab(form, 'بيانات').click();
    await expect(form.locator('[data-fit-pager] button')).toHaveText(['1 إلى 9', '10 إلى 16']);
    await form.locator('[data-measure-fields] input').nth(8).press('Enter');
    await expect(form.locator('[data-fit-pager] button').nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(form.locator('[data-measure-fields] input').first()).toBeFocused();
    await expectOrderFits(page, 'sixteen, after Enter on the ninth');
    await expect(form).toBeVisible();
    const { data } = await db().from('orders').select('id').eq('tenant_id', SHOP.tenantId).gte('created_at', startedAt);
    expect(data, 'Enter in a measurement makes no order').toEqual([]);
  } finally { await turnOthersOff(); }
});

// What the shop chose is kept: the first view is its default, and «اجعله الافتراضي» writes it.
test.describe('the shop\'s default view', () => {
  const settings = () => db().from('tenant_measurement_settings').select('default_view').eq('tenant_id', SHOP.tenantId).maybeSingle();
  test.afterEach(async () => { await db().from('tenant_measurement_settings').delete().eq('tenant_id', SHOP.tenantId); });

  test('«اجعله الافتراضي» on the order saves the view, and the next order opens on it', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1366, height: 657 });
    let form = await openOrder(page);
    // seen-order-inline-customer-task.md, item 4: a shop with no settings opens on «رسومي».
    await expect(viewTab(form, 'رسومي'), 'the default for a shop that chose none').toHaveAttribute('aria-selected', 'true');
    // On the default itself there is nothing to make the default.
    await expect(form.getByRole('button', { name: 'اجعله الافتراضي' })).toHaveCount(0);
    await viewTab(form, 'بيانات ورسم').click();
    await expectOrderFits(page, '«بيانات ورسم» with «اجعله الافتراضي» beside the switch');
    await form.getByRole('button', { name: 'اجعله الافتراضي' }).click();
    // The box is too narrow here for «(الافتراضي)» on the tab (BOX.markMin): the button goes, as on any default.
    await expect(form.getByRole('button', { name: 'اجعله الافتراضي' })).toHaveCount(0);
    await expect.poll(async () => (await settings()).data?.default_view, { message: 'the shop\'s default is saved' }).toBe('data_drawing');
    await page.goto('/orders', { waitUntil: 'domcontentloaded' });
    form = page.locator('[data-tailoring-order-form]');
    await page.goto(`/orders/new?from=orders&customerId=${CUSTOMER.id}`, { waitUntil: 'domcontentloaded' });
    await expect(viewTab(form, 'بيانات ورسم')).toHaveAttribute('aria-selected', 'true', { timeout: 20_000 });
  });
});

// seen-measure-guard-task.md, phase 4: four unusual measurements, each marked in its own field (amber, ⚠ inside it) and
// counted in the box's top line -- in the three views, nothing more to scroll and no field on another. Not saved.
for (const [width, height] of [[1366, 657], [390, 844]] as const) {
  test(`${width}x${height}: four unusual measurements marked, nothing scrolling`, async ({ browser }) => {
    test.setTimeout(180_000);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const form = await openOrder(page);
    await viewTab(form, 'بيانات').click();
    // Unusual whatever the customer has saved: a lost decimal point (three) and a cm figure in an inch shop.
    for (const [key, typed] of [['length', '300'], ['chest', '445'], ['neck', '38'], ['cuffLength', '30']] as const) {
      await field(form, key).fill(typed);
      await field(form, key).blur();
    }
    await expect(form.locator('[data-guard-status="4"]'), 'the four counted beside the unit').toBeVisible();
    await expect(form.locator('[data-measure-fields] [data-guard-mark]')).toHaveCount(4);
    for (const view of VIEWS) {
      await viewTab(form, view).click();
      await page.waitForTimeout(300);
      await expectOrderFits(page, `four unusual measurements «${view}»`);
      await expect(form.locator('[data-guard-status="4"]')).toBeVisible();
    }
    await page.context().close();
  });
}

// A measurement and its note typed on the order are saved on the customer by the order's own save, whichever view they were typed in.
test('a measurement and its note typed in «بيانات» are there in the other views, and one «حفظ الطلب» saves them and the order', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 657 });
  const startedAt = new Date().toISOString();
  const saved = async () => ((await db().from('customers').select('measurements').eq('id', CUSTOMER.id).single()).data?.measurements ?? {}) as Record<string, unknown>;
  const stored = (await db().from('customers').select('measurements').eq('id', CUSTOMER.id).single()).data?.measurements ?? null;
  const before = await saved();
  try {
    const form = await openOrder(page);
    await viewTab(form, 'بيانات').click();
    const chest = field(form, 'chest');
    // Not what is there already, in whichever unit the shop measures.
    const typed = (await chest.inputValue()) === '43' ? '44' : '43';
    await chest.fill(typed);
    // The note is behind the icon beside the field: a small box over it, the page not moving.
    await expect(form.locator('[data-measure-fields] textarea'), 'no note line under the fields').toHaveCount(0);
    const icon = form.locator('[data-measure-fields] [data-field="chest"] [data-note-button]');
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
      await viewTab(form, view).click();
      await expect(field(form, 'chest')).toHaveValue(typed);
    }
    // On the drawing the box being typed in opens in place, with the page's 48px field and the note's icon.
    await field(form, 'chest').focus();
    const open = form.locator('[data-figure-chip][data-field="chest"]');
    await expect(open).toHaveAttribute('data-open', '');
    await expect(open.locator('[data-note-button]')).toHaveAttribute('data-has-note', '');
    expect((await field(form, 'chest').boundingBox())!.height, 'the open field is 48px').toBe(48);
    await expectNoPageScroll(page, 'with a box open on the drawing');
    await form.getByRole('button', { name: /اختر التاريخ/ }).click();
    await page.getByRole('button', { name: 'اليوم' }).click();
    await form.getByRole('button', { name: 'اختر قماش...' }).click();
    await page.getByRole('option', { name: new RegExp(FABRIC.name) }).first().click();
    await form.getByRole('textbox', { name: 'سعر القطعة' }).fill('230');
    expect(await saved(), 'nothing is saved before the order is').toEqual(before);
    await form.getByRole('button', { name: 'حفظ الطلب' }).click();
    await expect(form).toBeHidden({ timeout: 20_000 });
    const { data: orders } = await db().from('orders').select('id').eq('tenant_id', SHOP.tenantId).eq('customer_id', CUSTOMER.id).gte('created_at', startedAt);
    expect(orders, 'one press, one order').toHaveLength(1);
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

// seen-figure-measures-on-thobe-task.md, item 5: a preference's button opens its own list -- under it, over it for the
// last of a column, a sheet from the bottom on a phone -- and a choice is on the button and on the thobe at once.
const insideWindow = async (page: Page, what: string) => {
  const r = (await page.getByRole('listbox').boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(r.x >= 0 && r.y >= 0 && r.x + r.width <= width && r.y + r.height <= height, `${what}: the list is whole on screen`).toBe(true);
  return r;
};
for (const [width, height] of [[1366, 657], [1920, 1080], [768, 1024], [390, 844]] as const) {
  test(`${width}x${height}: a preference is chosen from its own button's list, and taken back`, async ({ browser }) => {
    test.setTimeout(120_000);
    const stored = (await db().from('customers').select('measurements').eq('id', CUSTOMER.id).single()).data?.measurements ?? null;
    await db().from('customers').update({ measurements: { ...BODY, ...SIX } }).eq('id', CUSTOMER.id);
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    try {
      const form = await openOrder(page);
      if (width >= 900) await viewTab(form, 'رسومي').click(); else await orderTab(form, 'prefs');
      const button = (group: string) => form.locator(`[data-callout="${group}"]`);
      await expect(form.locator('[data-prefs-count="6"]')).toBeVisible();
      await expect(button('chestStyle'), 'not chosen yet').toContainText('اختر');
      await button('chestStyle').click();
      const list = page.getByRole('listbox');
      await expect(list).toBeVisible();
      await page.waitForTimeout(400);
      await expect(page.getByRole('option').last()).toHaveText('بدون تحديد');
      const at = await insideWindow(page, 'the first list');
      await expectNoPageScroll(page, 'with a list open');
      if (width < 640) {
        await expect(page.locator('[data-sheet] [role="listbox"]'), 'a sheet from the bottom').toBeVisible();
        for (const o of await page.getByRole('option').all()) expect((await o.boundingBox())!.height, 'an option is 48px').toBeGreaterThanOrEqual(48);
      } else {
        await expect(page.locator('[data-sheet]')).toHaveCount(0);
        const b = (await button('chestStyle').boundingBox())!;
        expect(at.y >= b.y + b.height || at.y + at.height <= b.y, 'the list does not cover its button').toBe(true);
      }
      await page.locator('[data-pref-option="pleated"]').click();
      await expect(list).toHaveCount(0);
      await expect(button('chestStyle')).not.toContainText('اختر');
      await expect(button('chestStyle').locator('[data-pref-shape] svg')).toBeVisible();
      await expect(button('chestStyle'), 'the focus is back on the button').toBeFocused();
      await expect(form.locator('[data-prefs-count="7"]')).toBeVisible();
      await button('chestStyle').click();
      await page.getByRole('option', { name: 'بدون تحديد' }).click();
      await expect(button('chestStyle')).toContainText('اختر');
      await expect(form.locator('[data-prefs-count="6"]')).toBeVisible();
      // The lowest button: its list is still whole on screen. Esc closes it and the page stays.
      await button('cuttingType').click();
      await expect(list).toBeVisible();
      await page.waitForTimeout(400);
      await insideWindow(page, 'the lowest button');
      await page.keyboard.press('Escape');
      await expect(list).toHaveCount(0);
      await expect(form, 'Esc closed the list only').toBeVisible();
      // The thobe's own part still opens its window.
      await form.locator('[data-zone="neck"]').first().dispatchEvent('click');
      await expect(page.getByRole('dialog', { name: 'تفضيلات الرقبة' })).toBeVisible();
    } finally {
      await page.context().close();
      await db().from('customers').update({ measurements: stored }).eq('id', CUSTOMER.id);
    }
  });
}

// The keyboard: Esc is a step back -- a window first, then the page.
test('Esc closes a window and stays on the order; with nothing open and nothing changed it leaves', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  const form = await openOrder(page);
  await form.locator('[data-zone="neck"]').first().dispatchEvent('click');
  await expect(page.getByRole('dialog', { name: 'تفضيلات الرقبة' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(form, 'Esc closed the window only').toBeVisible();
  // A note's box is a window too: Esc closes it, and the page stays. («بيانات»: a note button on every field; «رسومي» shows it on the open one.)
  await viewTab(form, 'بيانات').click();
  await form.locator('[data-measure-fields] [data-note-button]').first().click();
  await expect(page.locator('[data-note-popover]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-note-popover]')).toHaveCount(0);
  await expect(form, 'Esc closed the note only').toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
  await expect(page).toHaveURL(/\/orders$/);
});
