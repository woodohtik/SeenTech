import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers';
import { verticalPath } from './flow';
import { VERTICAL_SHOPS } from './shops';

// seen-open-verticals-task.md, phase 0: the golden path of furniture.
const shop = VERTICAL_SHOPS.find((s) => s.vertical === 'furniture')!;
verticalPath(shop);

// Wave 2 (item 3): a curtain line's calculator matches the sum worked by hand:
// 200 x 250 cm, pleats x2.5, 140 cm cloth, hems 15 / 20 / 5 ->
// 285 cm drop, 510 cm wide = 4 widths, 11.4 m.
test('furniture: the curtain calculator matches the hand sum', async ({ page }) => {
  await signInAs(page, shop.ownerEmail);
  await page.goto('/orders', { waitUntil: 'domcontentloaded' });
  await page.getByText('إنشاء طلب جديد').first().click();
  const form = page.getByRole('dialog', { name: 'إنشاء طلب جديد' });
  await expect(form).toBeVisible({ timeout: 15_000 });
  await form.getByText('نوع القطعة', { exact: true }).locator('..').getByRole('button').first().click();
  await page.getByRole('option', { name: 'ستارة', exact: true }).click();
  const calc = form.getByTestId('curtain-calculator');
  await expect(calc).toBeVisible();
  await calc.getByLabel('عرض الفتحة (سم)').fill('200');
  await calc.getByLabel('الارتفاع (سم)').fill('250');
  await calc.getByLabel('عرض القماش (سم)').fill('140');
  const result = calc.getByTestId('curtain-result-0');
  await expect(result).toContainText('4 عرض');
  await expect(result).toContainText('285');
  await expect(result).toContainText('11.4');
});
