import { expect, test, type Page } from '@playwright/test';

// seen-auth-page-polish-task.md: the sign-in and sign-up page, measured on the screen itself.
//   - 1440x900, sign-in: no scrolling at all (it was 156px too tall);
//   - 1280x720, sign-up, scrolled to the end: the blue panel still at the top and as tall as the screen, and
//     nothing under it -- no grey band of links, no empty room kept for the cookie notice;
//   - 390x844: no sideways scrolling, and the home and language bar stays at the top while the page scrolls;
//   - the agreement's box, drawn now, still ticks with the keyboard's space.
// Public pages only: no sign-in, nothing sent.

const toBottom = async (page: Page) => {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(300);
};
const metrics = (page: Page) => page.evaluate(() => ({
  scrollHeight: document.documentElement.scrollHeight,
  scrollWidth: document.documentElement.scrollWidth,
  innerHeight: window.innerHeight,
  scrollY: window.scrollY,
}));

test('1440x900: signing in needs no scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'تسجيل الدخول' })).toBeVisible({ timeout: 20_000 });
  const m = await metrics(page);
  expect(m.scrollHeight, `the page is ${m.scrollHeight}px on a ${m.innerHeight}px screen`).toBeLessThanOrEqual(m.innerHeight + 1);
});

test('1280x720: scrolled to the end of the sign-up, the blue panel is still the whole height, with nothing under it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/login?view=register');
  await expect(page.getByRole('button', { name: 'إنشاء حساب' })).toBeVisible({ timeout: 20_000 });
  await toBottom(page);
  expect((await metrics(page)).scrollY, 'the sign-up is taller than 720: it scrolled').toBeGreaterThan(0);
  const hero = await page.locator('[data-auth-hero]').boundingBox();
  expect(hero, 'the blue panel shows on a computer').not.toBeNull();
  expect(Math.abs(hero!.y), 'the panel is at the top').toBeLessThan(1);
  expect(Math.round(hero!.height)).toBe(720);
  // Under the panel's own bottom edge and across the page there is nothing: what is drawn at the bottom
  // corner on the panel's side is the panel itself.
  const atPanelBottom = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-auth-hero]'), [hero!.x + hero!.width / 2, 715] as const);
  expect(atPanelBottom, 'the panel reaches the bottom of the screen').toBe(true);
  // The policy links are inside the form's column, at its end -- not a band of their own.
  const links = page.getByRole('link', { name: 'سياسة الخصوصية' }).last();
  await expect(links).toBeVisible();
  expect(await links.evaluate((a) => !!a.closest('[data-auth-column]'))).toBe(true);
  expect(await page.locator('.pb-24').count()).toBe(0);
});

test('390x844: no sideways scrolling, and the bar stays at the top while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const url of ['/login', '/login?view=register']) {
    await page.goto(url);
    await expect(page.locator('[data-auth-bar]')).toBeVisible({ timeout: 20_000 });
    const m = await metrics(page);
    expect(m.scrollWidth, `${url}: ${m.scrollWidth}px wide on a 390px screen`).toBeLessThanOrEqual(390);
  }
  await toBottom(page);
  expect((await metrics(page)).scrollY).toBeGreaterThan(0);
  const bar = page.locator('[data-auth-bar]');
  expect(Math.abs((await bar.boundingBox())!.y), 'the bar is at the top').toBeLessThan(1);
  await expect(bar).toHaveAttribute('data-scrolled', 'true');
  await expect(page.getByRole('button', { name: 'الرجوع لصفحة الهبوط' })).toBeInViewport();
});

test('the agreement\'s drawn box ticks with the space bar, and a field that is left wrong says why', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/login?view=register');
  const agree = page.getByRole('checkbox');
  await agree.focus();
  await page.keyboard.press('Space');
  await expect(agree).toBeChecked();
  await page.keyboard.press('Space');
  await expect(agree).not.toBeChecked();
  const phone = page.getByLabel(/^رقم الجوال/);
  await phone.fill('0512');
  await phone.blur();
  await expect(phone).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('يرجى إدخال رقم جوال سعودي صحيح')).toBeVisible();
  await phone.fill('0551234567');
  await expect(phone).not.toHaveAttribute('aria-invalid', 'true');
});
