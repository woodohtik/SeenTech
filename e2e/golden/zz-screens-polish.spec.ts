import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { test, type Page } from '@playwright/test';
import { signIn, orderTab } from './helpers';
import { CUSTOMER } from './fixtures';

/**
 * Not a check: seen-home-order-login-polish-task.md, phases 0 and 7 -- the
 * screens the task changes, at 1366x657 and 390x750, of the test shop (no real
 * data), and the widths of a piece's quantity and price fields at 1366, 1024
 * and 390 (the lines that start with [polish] in the job's log). The same file
 * run on the code before and after gives the two sets. Only on ci/** branches
 * with GOLDEN_SCREENS=1 (artifact golden-screens, folder polish).
 */
test.skip(!process.env.GOLDEN_SCREENS, 'screens only with GOLDEN_SCREENS=1');

const OUT = path.join('golden-screens', 'polish');
const SIZES = [[1366, 657], [390, 750]] as const;

const settle = (page: Page, ms = 1500) => page.waitForTimeout(ms);
const go = async (page: Page, url: string) => { await page.goto(url, { waitUntil: 'domcontentloaded' }); await settle(page, 2500); };

async function shot(page: Page, size: string, name: string, act: () => Promise<unknown>, selector?: string) {
  try {
    await act();
    await settle(page, 800);
    const dir = path.join(OUT, size);
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${name}.png`);
    if (selector) await page.locator(selector).first().screenshot({ path: file });
    else await page.screenshot({ path: file, fullPage: true });
  } catch (e) {
    console.log(`[polish] ${size} ${name}: ${(e as Error).message.split('\n')[0]}`);
  }
}

/** A piece's row as the page measures it: the typed part of the quantity and of the price, and the two steppers. */
const rowWidths = (page: Page) => page.evaluate(() => {
  const row = document.querySelector('[data-order-piece-card]');
  const qty = row?.querySelector<HTMLInputElement>('input[id$="-qty"]');
  const price = row?.querySelector<HTMLInputElement>('input[id$="-price"]');
  if (!row || !qty || !price) return null;
  const end = parseFloat(getComputedStyle(price).paddingInlineEnd) || 0;
  const steps = [...qty.parentElement!.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().width));
  return {
    row: Math.round(row.getBoundingClientRect().width), quantity: Math.round(qty.getBoundingClientRect().width),
    price: Math.round(price.getBoundingClientRect().width - end), steps,
    scrolls: document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth,
  };
});

for (const [width, height] of SIZES) {
  const size = `${width}x${height}`;

  test(`polish: the sign-in page at ${size}`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    await shot(page, size, '07-login', () => go(page, '/login'));
    await shot(page, size, '07b-login-foot', () => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)), 'body');
    const text = await page.locator('body').innerText().catch(() => '');
    console.log(`[polish] ${size} login: ${JSON.stringify({
      version: /رقم النسخة/.test(text), business: /الرقم الوطني الموحد/.test(text), limited: /مسؤولية محدودة/.test(text),
      powered: (await page.locator('[data-branding], a:has-text("يعمل بنظام")').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim(),
    })}`);
  });

  test(`polish: the shop's screens at ${size}`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width, height });
    page.setDefaultTimeout(10_000);
    page.setDefaultNavigationTimeout(20_000);
    await signIn(page, 'owner');
    const wide = width >= 900;

    await shot(page, size, '02-home', () => go(page, '/dashboard'));
    // The menu: the side column on a computer, the drawer behind «القائمة» on a phone.
    if (wide) await shot(page, size, '01-menu', async () => undefined, 'aside');
    else {
      await shot(page, size, '01-menu', () => page.getByRole('button', { name: 'القائمة' }).first().click());
      await page.keyboard.press('Escape').catch(() => {});
      await go(page, '/dashboard');
    }
    await shot(page, size, '03-quick-start', () => go(page, '/start'));

    const form = page.locator('[data-tailoring-order-form]');
    await shot(page, size, '04-new-order', async () => {
      await go(page, `/orders/new?from=orders&customerId=${CUSTOMER.id}`);
      await form.locator('[data-order-piece-card]').first().waitFor();
      await form.locator('#order-item-0-qty').fill('12');
      await form.locator('#order-item-0-price').fill('12500');
    });
    await shot(page, size, '04b-piece-row', async () => undefined, '[data-order-piece-card]');
    console.log(`[polish] ${size} row: ${JSON.stringify(await rowWidths(page).catch(() => null))}`);
    await shot(page, size, '05-payment', () => orderTab(form, 'pay'), '[data-order-money]');
    console.log(`[polish] ${size} payment: ${JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-order-money] [role="group"] button')].map((b) => {
      const icon = b.querySelector('svg')?.getBoundingClientRect();
      const range = document.createRange();
      const label = [...b.querySelectorAll('span')].pop();
      if (label) range.selectNodeContents(label);
      const lines = label ? new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size : 0;
      const text = label ? range.getBoundingClientRect() : null;
      // Arabic: the icon is to the right of the text.
      return { name: (b.textContent || '').trim(), lines, gap: icon && text ? Math.round(Math.min(Math.abs(icon.left - text.right), Math.abs(text.left - icon.right))) : null };
    })).catch(() => null))}`);

    await shot(page, size, '06-add-tailor', async () => {
      await go(page, '/settings?tab=staff');
      await page.getByRole('button', { name: 'إضافة موظف' }).first().click();
      await page.getByRole('heading', { name: 'إضافة موظف جديد' }).waitFor();
      await page.getByLabel('الاسم الكامل').fill('محمد الغامدي');
    });
    await shot(page, size, '06b-add-tailor-name', async () => undefined, '[role="dialog"] form > div:first-child');
    console.log(`[polish] ${size} voice: ${JSON.stringify(await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>('[role="dialog"] input[name="name"]');
      const box = input?.closest('label, div')?.parentElement;
      const mic = box?.querySelector('button');
      if (!input || !mic) return null;
      // The field's frame: the nearest ancestor of the input that draws a border.
      let frame: HTMLElement | null = input.parentElement;
      while (frame && parseFloat(getComputedStyle(frame).borderTopWidth) === 0) frame = frame.parentElement;
      const f = frame?.getBoundingClientRect(); const m = mic.getBoundingClientRect();
      return f ? { mic: [Math.round(m.width), Math.round(m.height)], inside: { top: Math.round(m.top - f.top), bottom: Math.round(f.bottom - m.bottom), left: Math.round(m.left - f.left), right: Math.round(f.right - m.right) } } : null;
    }).catch(() => null))}`);
  });
}

// The two fields' widths where the task asks for them besides the two sizes above.
test('polish: a piece\'s quantity and price fields at 1024', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1024, height: 704 });
  await signIn(page, 'owner');
  await go(page, `/orders/new?from=orders&customerId=${CUSTOMER.id}`);
  await page.locator('[data-tailoring-order-form] [data-order-piece-card]').first().waitFor();
  console.log(`[polish] 1024x704 row: ${JSON.stringify(await rowWidths(page).catch(() => null))}`);
});
