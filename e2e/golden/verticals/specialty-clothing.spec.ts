import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers';
import { verticalPath } from './flow';
import { VERTICAL_SHOPS } from './shops';

// seen-open-verticals-task.md, phase 0: the golden path of specialty_clothing.
const shop = VERTICAL_SHOPS.find((s) => s.vertical === 'specialty_clothing')!;
verticalPath(shop);

// Wave 3 (item 3): six sizes on a line make its pieces -- 10+20+15+8+4+3 = 60.
test('specialty_clothing: a six-size matrix sets the line to 60 pieces', async ({ page }) => {
  await signInAs(page, shop.ownerEmail);
  await page.goto('/orders', { waitUntil: 'domcontentloaded' });
  await page.getByText('إنشاء طلب جديد').first().click();
  const form = page.getByRole('dialog', { name: 'إنشاء طلب جديد' });
  await expect(form).toBeVisible({ timeout: 15_000 });
  const matrix = form.getByTestId('size-matrix');
  await expect(matrix).toBeVisible();
  for (const [size, qty] of [['S', '10'], ['M', '20'], ['L', '15'], ['XL', '8'], ['2XL', '4'], ['3XL', '3']] as const) {
    await matrix.getByLabel(size, { exact: true }).fill(qty);
  }
  await expect(matrix.getByTestId('size-matrix-total')).toContainText('60');
});
