import { expect, type Locator, type Page } from '@playwright/test';
import { STAFF, TEST_PASSWORD } from './fixtures';

/**
 * Signs in with email and password, as the shop's people do. When the
 * account is already signed in elsewhere (an earlier path), the app asks
 * whether to move the session here -- answered yes, as a person would.
 */
export async function signIn(page: Page, who: keyof typeof STAFF): Promise<void> {
  return signInAs(page, STAFF[who].email);
}

/** The same, by email -- a vertical test shop's owner (verticals/shops.ts). */
export async function signInAs(page: Page, email: string): Promise<void> {
  // Someone who has seen the first-visit tour (it would cover every screen
  // after each page load) -- the tour's own flag (OnboardingTour.tsx).
  await page.addInitScript(() => { try { localStorage.setItem('hasSeenOnboarding', 'true'); } catch { /* none */ } });
  await page.goto('/login');
  await page.getByPlaceholder('example@mail.com أو 05xxxxxxxx').fill(email);
  await page.getByPlaceholder('••••••••').first().fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'تسجيل الدخول' }).first().click();

  const moveHere = page.getByRole('button', { name: 'نعم، الدخول في هذا الجهاز' });
  await expect.poll(async () => !/\/login/.test(page.url()) || (await moveHere.isVisible()), { timeout: 30_000 }).toBe(true);
  if (await moveHere.isVisible()) await moveHere.click();

  // Out of the sign-in page, into the app.
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
  await dismissTour(page);
}

/** The first-visit tour covers the screen; a person skips it. */
export async function dismissTour(page: Page): Promise<void> {
  const skip = page.getByRole('button', { name: 'تخطي' });
  try {
    await skip.waitFor({ state: 'visible', timeout: 5_000 });
    await skip.click();
  } catch {
    /* no tour this time */
  }
}

/**
 * «طلب جديد» opens the order, its customer chosen in the strip's field
 * (seen-order-one-page-customer-task.md): types the name in the combobox «العميل» and
 * chooses them from its list. Gives back the order page, the customer on it.
 */
export async function chooseOrderCustomer(page: Page, name: string): Promise<Locator> {
  const form = page.getByRole('region', { name: 'إنشاء طلب جديد' });
  await form.getByRole('combobox', { name: 'العميل' }).fill(name);
  // The customer's row (its name alone), not «أضف "…" كعميل جديد», which has the name too.
  await page.getByRole('listbox', { name: 'العميل' }).getByRole('option')
    .filter({ has: page.getByText(name, { exact: true }) }).first().click();
  await expect(form.getByRole('group', { name: 'العميل' })).toContainText(name, { timeout: 20_000 });
  return form;
}

/**
 * Under 900px the new order is four tabs -- «القطع», «المقاسات», «التفضيلات» and «الدفع» (with the
 * date and the tailor) (seen-order-measure-inline-task.md, phase 3). On a computer it is one page with
 * no tabs, and this does nothing. Decided by the window's width, not by looking for the tabs: the
 * order may not be drawn yet when this is called, and the press waits for its tab.
 */
export async function orderTab(form: Locator, name: 'pieces' | 'measures' | 'prefs' | 'pay'): Promise<void> {
  if ((form.page().viewportSize()?.width ?? 1280) < 900) await form.locator(`[data-order-tabs] [data-tab="${name}"]`).click();
}

/**
 * A new order, from the orders page, as the window shows it (seen-mobile-first-task.md): under 1024px (a
 * phone, a tablet) «جديد» in the bottom bar, then «طلب جديد»; from 1024 the page's «إنشاء طلب جديد».
 */
export async function openNewOrder(page: Page): Promise<void> {
  if ((page.viewportSize()?.width ?? 1280) < 1024) {
    const open = async () => {
      await page.getByRole('navigation', { name: 'التنقل' }).getByRole('button', { name: 'جديد' }).click({ timeout: 20_000 });
      await page.getByRole('dialog', { name: 'جديد' }).getByRole('button', { name: /طلب جديد/ }).click({ timeout: 10_000 });
    };
    // Chromium at times drops one of a page's own files as it opens (net::ERR_ABORTED), and the app loads the page
    // again by itself (src/lib/chunkRecovery.ts): CI runs 53180897351 and 53220351406. One such load is let by, and
    // «جديد» is pressed again. A window that closes with no load of the page still fails.
    let loads = 0;
    const count = () => { loads += 1; };
    page.on('domcontentloaded', count);
    try {
      await open().catch((error) => { if (loads !== 1) throw error; return open(); });
    } finally { page.off('domcontentloaded', count); }
  } else await page.getByText('إنشاء طلب جديد').first().click();
}

/**
 * An order's «التفاصيل», found by its number. Under 1024px (the phone and the tablet upright,
 * seen-mobile-first-task.md) the search is in the top bar behind «بحث», and the details are in the
 * card's sheet; on the desktop the page's own search and the row's button.
 */
export async function openOrderDetails(page: Page, orderNumber: number | string, customerName: string): Promise<void> {
  const search = page.getByPlaceholder('ابحث برقم الطلب أو اسم العميل...');
  if ((page.viewportSize()?.width ?? 1280) < 1024) {
    if (!(await search.isVisible())) await page.getByRole('button', { name: 'بحث', exact: true }).click({ timeout: 20_000 });
    await search.fill(String(orderNumber));
    await page.locator('[data-list-card]').filter({ hasText: `#${orderNumber}` }).first().getByRole('button', { name: customerName }).click({ timeout: 20_000 });
    await page.getByRole('dialog').getByRole('button', { name: 'التفاصيل' }).click();
  } else {
    await search.fill(String(orderNumber));
    await page.getByRole('button', { name: 'التفاصيل' }).first().click();
  }
}
