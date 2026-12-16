import { expect, test, type Page } from '@playwright/test';
import { signIn, orderTab } from './helpers';
import { CUSTOMER } from './fixtures';
import { FIT_SIZES, expectNoPageScroll } from './fitGuard';
import { BUSINESS_INFO } from '../../src/constants/businessInfo';

// seen-home-order-login-polish-task.md, phase 7: what the task changed, measured on the screen itself.
//   - a piece's card on the eight windows: the quantity between two 44px buttons, the price without the
//     riyal's mark, a whole figure read in each, nothing of the card over another part or outside it,
//     and the page still does not scroll;
//   - the four ways to pay: each one line, its icon 8px at most from its name;
//   - the voice button of «إضافة موظف»: inside the field's frame, a clear pixel on every side;
//   - «الرئيسية»: the gift button beside the bell, «الطلبات» straight under «الرئيسية» in the menu;
//   - the sign-in pages: «يعمل بنظام سين» from the settings in its own order, one line of policies, no build
//     number and nothing of the business's details.
// «الوصول السريع» with no empty cell on the eight windows is in 21-quick-start.spec.ts.
const ORDER_URL = `/orders/new?from=orders&customerId=${CUSTOMER.id}`;
// The piece is a card in the 20rem column since seen-order-measure-inline-task.md (it was a row across the page): the
// quantity and the price share its line, and what matters is that a whole figure is read in each.
const QTY_FIELD = 40;
const PRICE_FIELD = 56;
const PRESS = 44;

test('the sign-in pages: «يعمل بنظام سين» from the settings, one line of policies, no build number and no business details', async ({ page }) => {
  // A visitor reads the name and the link from the public route: two fields, an https link, five minutes of cache.
  const answer = await page.request.get('/api/public/branding');
  expect(answer.status()).toBe(200);
  const branding = await answer.json();
  expect(Object.keys(branding).sort()).toEqual(['companyName', 'websiteUrl']);
  expect(branding.websiteUrl).toMatch(/^https:\/\//);
  expect(answer.headers()['cache-control']).toContain('max-age=300');
  // The test shop's platform has no identity setting: the default.
  expect(branding).toEqual({ companyName: 'سين', websiteUrl: 'https://seentech.io' });

  for (const [width, height] of [[1366, 657], [390, 750]] as const) {
    const size = `${width}x${height}`;
    await page.setViewportSize({ width, height });
    await page.goto('/login');
    const link = page.locator('[data-branding]').first();
    await expect(link, size).toBeVisible({ timeout: 20_000 });
    // The same link, whatever a closing slash: the browser's cleaning writes the link whole.
    expect(new URL((await link.getAttribute('href'))!).href, size).toBe(new URL(branding.websiteUrl).href);
    await expect(link, size).toHaveAttribute('target', '_blank');
    expect((await link.innerText()).replace(/\s+/g, ' ').trim(), size).toBe(`يعمل بنظام ${branding.companyName}`);
    // In its own order on an Arabic page: «يعمل بنظام» to the right of the name, the arrow to its left.
    const order = await link.evaluate((a) => {
      const [words, name] = [...a.querySelectorAll('span')].map((s) => s.getBoundingClientRect());
      const arrow = a.querySelector('svg')!.getBoundingClientRect();
      return { words: [words.left, words.right], name: [name.left, name.right], arrow: [arrow.left, arrow.right], dir: getComputedStyle(a).direction };
    });
    expect(order.dir, size).toBe('rtl');
    expect(order.words[0], `${size}: «يعمل بنظام» is before the name`).toBeGreaterThanOrEqual(order.name[1] - 1);
    expect(order.name[0], `${size}: the arrow is after the name`).toBeGreaterThanOrEqual(order.arrow[1] - 1);

    const text = await page.locator('body').innerText();
    for (const gone of ['رقم النسخة', 'الرقم الوطني الموحد', 'العنوان الوطني', BUSINESS_INFO.unifiedNumber, BUSINESS_INFO.legalName.ar]) {
      expect(text, `${size}: «${gone}» on the sign-in page`).not.toContain(gone);
    }
    await expect(page.locator('[data-business-footer]'), size).toHaveCount(0);
    const policies = page.locator('[data-policy-links]');
    await expect(policies.getByRole('link'), size).toHaveText(['سياسة الخصوصية', 'شروط الاستخدام']);
    await expect(policies.getByRole('button', { name: 'إعدادات الكوكيز' }), size).toBeVisible();
    // One line of them where there is room for one.
    if (width >= 900) {
      const middles = await policies.locator('a, button').evaluateAll((els) => els.map((e) => { const b = e.getBoundingClientRect(); return (b.top + b.bottom) / 2; }));
      expect(Math.max(...middles) - Math.min(...middles), `${size}: the policies are one line`).toBeLessThanOrEqual(4);
    }
  }

  // The partner's sign-in page: the same line, and nothing of the business's details.
  await page.goto('/partner/login');
  await expect(page.locator('[data-policy-links]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-business-footer]')).toHaveCount(0);
  expect(await page.locator('body').innerText()).not.toContain('الرقم الوطني الموحد');
});

test('«الرئيسية»: the gift button beside the bell opens the referral program; «الطلبات» is straight under «الرئيسية»', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, 'owner');
  for (const [width, height] of [[1366, 657], [390, 750]] as const) {
    const size = `${width}x${height}`;
    await page.setViewportSize({ width, height });
    await page.goto('/dashboard');
    const gift = page.locator('[data-referral-button]');
    await expect(gift, size).toBeVisible({ timeout: 20_000 });
    await expect(gift, size).toHaveAttribute('aria-label', 'برنامج الإحالة');
    await expect(gift, size).toHaveAttribute('title', 'برنامج الإحالة');
    const bell = page.getByRole('button', { name: 'التنبيهات' }).first();
    await expect(bell, size).toBeVisible();
    const [g, b] = [await gift.boundingBox(), await bell.boundingBox()];
    expect(Math.min(g!.width, g!.height), `${size}: the gift button is ${Math.round(g!.width)}x${Math.round(g!.height)}`).toBeGreaterThanOrEqual(PRESS);
    expect(Math.abs((g!.y + g!.height / 2) - (b!.y + b!.height / 2)), `${size}: the gift and the bell are on one line`).toBeLessThanOrEqual(6);
    // Beside it, on the side the page starts from: nothing between the two.
    expect(g!.x - (b!.x + b!.width), `${size}: the gift is beside the bell`).toBeLessThanOrEqual(24);
    expect(g!.x, `${size}: the gift is before the bell`).toBeGreaterThanOrEqual(b!.x + b!.width - 1);
    await expect(page.getByTestId('home-attention'), size).toHaveCount(0);
    if (width >= 900) {
      const menu = (await page.locator('aside nav [data-nav-label]').allInnerTexts()).map((s) => s.trim());
      expect(menu.indexOf('الطلبات'), `${size}: the menu is ${menu.join('، ')}`).toBe(menu.indexOf('الرئيسية') + 1);
      expect(menu.indexOf('الرئيسية'), size).toBeGreaterThanOrEqual(0);
      expect(menu, size).not.toContain('برنامج الإحالة');
    }
  }
  await page.locator('[data-referral-button]').click();
  await expect(page).toHaveURL(/\/referral$/);
});

type Row = {
  list: number; row: number; quantity: number; price: number; mark: number; steps: Array<[number, number]>;
  spills: number; outside: string[]; overlaps: string[];
};
const measureRow = (page: Page) => page.evaluate((): Row => {
  const row = document.querySelector<HTMLElement>('[data-order-piece-card]')!;
  const r = row.getBoundingClientRect();
  const qty = row.querySelector<HTMLInputElement>('input[id$="-qty"]')!;
  const price = row.querySelector<HTMLInputElement>('input[id$="-price"]')!;
  const mark = price.parentElement!.querySelector('svg, img')!.getBoundingClientRect();
  const name = (e: Element) => (e.className.toString().match(/grid-area:(\w+)/) ?? [])[1] ?? e.tagName.toLowerCase();
  // Each part of the row with whatever it draws: a figure that leaves its cell is caught too.
  const parts = [...row.children].filter((k) => k.getBoundingClientRect().width > 0).map((k) => {
    const inner = [k, ...k.querySelectorAll('*')].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0);
    const b = k.getBoundingClientRect();
    return { name: name(k), left: Math.min(...inner.map((i) => i.left)), right: Math.max(...inner.map((i) => i.right)), top: b.top, bottom: b.bottom };
  });
  const overlaps: string[] = [];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = parts[i]; const b = parts[j];
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps.push(`${a.name}/${b.name}`);
  }
  return {
    list: Math.round(row.parentElement!.clientWidth), row: Math.round(r.width),
    quantity: Math.round(qty.getBoundingClientRect().width * 10) / 10,
    price: Math.round(price.getBoundingClientRect().width * 10) / 10, mark: Math.round(mark.width * 10) / 10,
    steps: [...qty.parentElement!.querySelectorAll('button')].map((b) => { const s = b.getBoundingClientRect(); return [Math.round(s.width), Math.round(s.height)] as [number, number]; }),
    spills: row.scrollWidth - row.clientWidth,
    outside: parts.filter((p) => p.left < r.left - 0.5 || p.right > r.right + 0.5).map((p) => p.name),
    overlaps,
  };
});

type Pay = { name: string; label: string | null; title: string | null; lines: number; gap: number | null; inside: boolean };
const measurePay = (page: Page) => page.evaluate((): Pay[] => [...document.querySelectorAll('[data-order-money] [role="group"] button')].map((b) => {
  const group = b.querySelector('[data-pay-name]')!;
  const text = group.lastElementChild!;
  const range = document.createRange();
  range.selectNodeContents(text);
  const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  const icon = group.querySelector('svg')?.getBoundingClientRect();
  const t = range.getBoundingClientRect(); const g = group.getBoundingClientRect(); const box = b.getBoundingClientRect();
  return {
    name: (b.textContent || '').trim(), label: b.getAttribute('aria-label'), title: b.getAttribute('title'), lines,
    gap: icon ? Math.round(Math.min(Math.abs(icon.left - t.right), Math.abs(t.left - icon.right)) * 10) / 10 : null,
    inside: g.left >= box.left - 0.5 && g.right <= box.right + 0.5,
  };
}));

test('a piece\'s row on the eight windows: room for the quantity and the price; the ways to pay each on one line', async ({ page }) => {
  test.setTimeout(360_000);
  await signIn(page, 'owner');
  for (const [width, height] of FIT_SIZES) {
    const size = `${width}x${height}`;
    await page.setViewportSize({ width, height });
    await page.goto(ORDER_URL, { waitUntil: 'domcontentloaded' });
    const form = page.locator('[data-tailoring-order-form]');
    await expect(form.locator('[data-order-piece-card]').first(), size).toBeVisible({ timeout: 20_000 });
    await form.locator('#order-item-0-qty').fill('12');
    await form.locator('#order-item-0-price').fill('12500');
    await page.waitForTimeout(400);

    const row = await measureRow(page);
    console.log(`[polish] ${size} row: ${JSON.stringify(row)}`);
    expect(row.quantity, `${size}: the quantity's field (the list is ${row.list}px)`).toBeGreaterThanOrEqual(QTY_FIELD);
    expect(row.price - row.mark, `${size}: the price's field without the riyal's mark (the field ${row.price}, the mark ${row.mark}, the list ${row.list}px)`).toBeGreaterThanOrEqual(PRICE_FIELD);
    expect(row.steps, size).toHaveLength(2);
    for (const [w, h] of row.steps) {
      expect(w, `${size}: a quantity button is ${w}x${h}`).toBeGreaterThanOrEqual(PRESS);
      // As tall as its 44px box, inside the box's two 1px edges.
      expect(h + 2, `${size}: a quantity button is ${w}x${h}`).toBeGreaterThanOrEqual(PRESS);
    }
    expect(row.spills, `${size}: the row holds more than its width`).toBeLessThanOrEqual(0);
    expect(row.outside, `${size}: parts of the row outside it`).toEqual([]);
    expect(row.overlaps, `${size}: parts of the row on each other`).toEqual([]);
    // What was typed is all there to read: the whole of «12500» inside the price's field.
    const cut = await form.locator('#order-item-0-price').evaluate((e: HTMLInputElement) => e.scrollWidth - e.clientWidth);
    expect(cut, `${size}: the price is cut`).toBeLessThanOrEqual(0);
    await expectNoPageScroll(page, `the new order at ${size}`);

    await orderTab(form, 'pay');
    await expect(form.locator('[data-order-money]'), size).toBeVisible();
    // How far the money's column scrolls with nothing paid: on a low window (1280x609) it already did before the task.
    const sideBefore = await form.locator('[data-order-side]').evaluate((e: HTMLElement) => e.scrollHeight - e.clientHeight);
    // seen-order-invoice-partial-payment-task.md, phase 1: «الحالة» and, once something is paid, «دفع بـ».
    await form.locator('#order-paid').fill('100');
    await expect(form.locator('[data-paid-with]'), size).toBeVisible();
    const pay = await measurePay(page);
    console.log(`[polish] ${size} payment: ${JSON.stringify(pay)}`);
    expect(pay.map((p) => p.name), size).toEqual(['عند الاستلام', 'دفع جزئي', 'مدفوع', 'نقدي', 'شبكة', 'نقدي + شبكة']);
    for (const p of pay) {
      expect(p.lines, `${size}: «${p.name}» is on ${p.lines} lines`).toBe(1);
      expect(p.inside, `${size}: «${p.name}» leaves its button`).toBe(true);
      if (p.gap !== null) expect(p.gap, `${size}: «${p.name}» is ${p.gap}px from its icon`).toBeLessThanOrEqual(8);
    }
    // The whole name is still the button's, for a screen reader and on hover.
    expect(pay[0].label, size).toBe('الدفع عند الاستلام');
    expect(pay[0].title, size).toBe('الدفع عند الاستلام');
    const money = Math.max(...await form.locator('[data-order-money] [role="group"]').evaluateAll((gs: HTMLElement[]) => gs.map((g) => g.scrollWidth - g.clientWidth)));
    expect(money, `${size}: the ways to pay hold more than their width`).toBeLessThanOrEqual(0);
    // With something paid, «دفع بـ» shows. What may add height: the notice of no open shift, which came before the
    // task (useShiftGate) and shows with any amount, and «دفع بـ»'s own line -- under the state since
    // seen-full-live-test-2026-12-13-task.md, ت2 (the founder: «لازم سطرين»; it shared the state's line before).
    // Nothing else (phase 5, no new scroll).
    const side = await form.locator('[data-order-side]').evaluate((e: HTMLElement) => e.scrollHeight - e.clientHeight);
    const notice = await form.locator('[data-shift-notice]').evaluateAll((ns: HTMLElement[]) => ns.reduce((h, n) => h + n.getBoundingClientRect().height + 8, 0));
    const paidWith = await form.locator('[data-paid-with]').evaluate((e: HTMLElement) => e.getBoundingClientRect().height + 6);
    console.log(`[polish] ${size} money column: scroll ${sideBefore} with nothing paid, ${side} with 100 paid; the shift notice ${notice}, «دفع بـ» ${paidWith}`);
    expect(side - Math.max(0, sideBefore), `${size}: the money's column grows with something paid (the shift notice ${notice}px, «دفع بـ» ${paidWith}px)`).toBeLessThanOrEqual(notice + paidWith + 1);
    // Where nothing scrolled before the notice, nothing scrolls now (1366x657 and taller: no scroll at all).
    if (sideBefore <= 0 && notice === 0) expect(side, `${size}: the money's column scrolls with something paid`).toBeLessThanOrEqual(1);
    await expectNoPageScroll(page, `the new order's payment at ${size}`);
  }
});

test('«إضافة موظف»: the voice button is inside the name\'s field, a clear pixel on every side', async ({ page }) => {
  test.setTimeout(180_000);
  // The button shows only where the browser can listen: a stand-in, so the test does not depend on the browser's build.
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    if (!w.SpeechRecognition && !w.webkitSpeechRecognition) w.webkitSpeechRecognition = class { start() {} stop() {} abort() {} };
  });
  await signIn(page, 'owner');
  await page.goto('/settings?tab=staff');
  await page.getByRole('button', { name: 'إضافة موظف' }).first().click();
  await expect(page.getByRole('heading', { name: 'إضافة موظف جديد' })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel('الاسم الكامل').fill('محمد الغامدي');
  for (const [width, height] of FIT_SIZES) {
    const size = `${width}x${height}`;
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    const m = await page.getByLabel('الاسم الكامل').evaluate((input) => {
      const frame = input.parentElement!;
      const mic = frame.querySelector('button')!;
      const f = frame.getBoundingClientRect(); const b = mic.getBoundingClientRect();
      const icon = mic.querySelector('svg')!.getBoundingClientRect();
      return {
        mic: [Math.round(b.width * 10) / 10, Math.round(b.height * 10) / 10], frame: [Math.round(f.width), Math.round(f.height)],
        inside: [b.top - f.top, f.bottom - b.bottom, b.left - f.left, f.right - b.right].map((n) => Math.round(n * 10) / 10),
        centred: Math.abs((icon.left + icon.right) / 2 - (b.left + b.right) / 2) < 1 && Math.abs((icon.top + icon.bottom) / 2 - (b.top + b.bottom) / 2) < 1,
        clipped: getComputedStyle(frame).overflow,
      };
    });
    console.log(`[polish] ${size} voice: ${JSON.stringify(m)}`);
    for (const side of m.inside) expect(side, `${size}: the voice button is ${m.mic} in a field of ${m.frame}, inside by ${m.inside} (top, bottom, left, right)`).toBeGreaterThanOrEqual(1);
    expect(m.mic[0], `${size}: the voice button is ${m.mic}`).toBeGreaterThanOrEqual(PRESS);
    expect(m.centred, `${size}: the microphone is in the middle of its button`).toBe(true);
  }
});
