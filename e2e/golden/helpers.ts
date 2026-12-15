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
 * Under 900px the new order is two tabs -- «القطع» and «التسليم والدفع» (the date, the tailor, the
 * money) -- and a piece's page three: «المقاسات», «التفضيلات» (the thobe) and «إضافات»
 * (seen-quick-start-and-no-scroll-order-task.md, phases 3 and 4). On a computer there are no tabs
 * and these do nothing. Decided by the window's width, not by looking for the tabs: the order may
 * not be drawn yet when this is called, and the press waits for its tab.
 */
const tabbed = (inside: Locator) => (inside.page().viewportSize()?.width ?? 1280) < 900;

export async function orderTab(form: Locator, name: 'pieces' | 'pay'): Promise<void> {
  if (tabbed(form)) await form.locator(`[data-order-tabs] [data-tab="${name}"]`).click();
}

export async function pieceTab(piece: Locator, name: 'measures' | 'figure' | 'extras'): Promise<void> {
  if (tabbed(piece)) await piece.locator(`[data-measure-tabs] [data-tab="${name}"]`).click();
}

/**
 * A new order, from the orders page, as the window shows it (seen-mobile-first-task.md): under 1024px (a
 * phone, a tablet) «جديد» in the bottom bar, then «طلب جديد»; from 1024 the page's «إنشاء طلب جديد».
 */
export async function openNewOrder(page: Page): Promise<void> {
  if ((page.viewportSize()?.width ?? 1280) < 1024) {
    await page.getByRole('navigation', { name: 'التنقل' }).getByRole('button', { name: 'جديد' }).click({ timeout: 20_000 });
    await page.getByRole('dialog', { name: 'جديد' }).getByRole('button', { name: /طلب جديد/ }).click();
  } else await page.getByText('إنشاء طلب جديد').first().click();
}
