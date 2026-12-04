import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { test } from '@playwright/test';
import { signIn } from './helpers';
import { CUSTOMER } from './fixtures';

/**
 * seen-order-page-no-scroll-task.md, phases 0 and 4: each part of the new-order
 * form on its own, at 390 / 820 / 1280 / 1440, with a customer and two items --
 * run on the window (before) and on the page (after), compared part by part.
 * Only on ci/** branches with GOLDEN_SCREENS=1 (artifact golden-screens).
 */
test.skip(!process.env.GOLDEN_SCREENS, 'screens only with GOLDEN_SCREENS=1');

const OUT = path.join('golden-screens', 'order-parts');
const SIZES = [[390, 844], [820, 1180], [1280, 800], [1440, 900]] as const;

for (const [width, height] of SIZES) {
  test(`order form parts at ${width}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    page.setDefaultTimeout(10_000);
    await signIn(page, 'owner');
    // The window opens from this link; the page is redirected to from it.
    await page.goto(`/orders?customerId=${CUSTOMER.id}`, { waitUntil: 'domcontentloaded' });
    const form = page.locator('[data-tailoring-order-form]');
    await form.waitFor();
    await form.getByRole('button', { name: 'إضافة صنف' }).first().click();
    await page.waitForTimeout(1200);
    const dir = path.join(OUT, String(width));
    mkdirSync(dir, { recursive: true });

    const parts = await page.evaluate(() => {
      const f = document.querySelector('[data-tailoring-order-form]')!;
      const tag = (name: string, e: Element | null | undefined) => { if (e) e.setAttribute('data-shot', name); return e ? name : null; };
      const label = [...f.querySelectorAll('label')].find((l) => l.textContent?.includes('تاريخ التسليم المتوقع'));
      const save = f.querySelector('button[type=submit]');
      return [
        tag('1-header', f.firstElementChild),
        tag('2-fields', label?.closest('.grid')),
        tag('3-measurements', [...f.querySelectorAll('h4')].find((h) => h.closest('.rounded-3xl') && h.closest('.bg-brand\\/5') && h !== f.firstElementChild)?.closest('.rounded-3xl')),
        tag('4-item', f.querySelector('.bg-surface-muted.rounded-2xl')),
        tag('5-style-options', f.querySelector('[role=group][aria-labelledby^="style-group-"]')?.parentElement?.parentElement),
        tag('6-money', f.querySelector('.bg-brand.text-white.rounded-2xl')),
        tag('7-notes-images', f.querySelector('#order-notes')?.closest('.space-y-5')),
        tag('8-actions', save?.parentElement?.parentElement),
      ].filter(Boolean) as string[];
    });
    for (const name of parts) {
      await page.locator(`[data-shot="${name}"]`).first().screenshot({ path: path.join(dir, `${name}.png`) })
        .catch((e) => console.log(`[order-parts] ${width} ${name}: ${(e as Error).message.split('\n')[0]}`));
    }
    await page.screenshot({ path: path.join(dir, '0-whole.png'), fullPage: true });
  });
}
