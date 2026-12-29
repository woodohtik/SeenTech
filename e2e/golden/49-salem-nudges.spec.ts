import { expect, test, type Page, type Route } from '@playwright/test';
import { signUpTrial, skipFirstOrderGuide, trialEmail } from './trialShop';

// Golden path 49 (seen-salem-employee-task.md, phase 4): Salem writes first. On opening the system his messages
// come without the chat opening (founder question 1): a green count on his picture and the first message beside
// it for 7 seconds, then the count alone. Opening the chat: his messages there, one bubble each, the order number
// a link that opens it; seen, the count goes. On the phone the count and the message are on his face in the top
// bar, and pressing the message opens the chat (counted as clicked). His page has «يراسلني من نفسه».
// CI's test shop has the assistant off: the status and the messages are drawn here (what /api/assistant/nudges
// sends), so what is checked is the screen. Shots in golden-screens/salem-nudges.

const SHOTS = 'golden-screens/salem-nudges';
const STATUS = { isEnabled: true, remaining: 18, dailyLimit: 30, optedIn: true, canOptIn: true, provider: 'openai' };
const WELCOME = [
  { id: '0b7a1c2e-1111-4222-8333-944455556601', kind: 'welcome', body: 'صباح الخير يا فهد', at: '' },
  { id: '0b7a1c2e-1111-4222-8333-944455556602', kind: 'welcome', body: 'أمس دخل 2,340 ريال من 7 فواتير، وسلمنا 3 طلبات', at: '' },
  { id: '0b7a1c2e-1111-4222-8333-944455556603', kind: 'dueToday', body: '[طلب 1045](/orders?q=1045) موعده اليوم وباقي عند المعلم', at: '' },
  { id: '0b7a1c2e-1111-4222-8333-944455556604', kind: 'welcome', body: 'إذا احتجتني بأي شي أنا موجود', at: '' },
];

async function drawSalem(page: Page) {
  const reads: Array<{ ids: string[]; clicked: boolean }> = [];
  const prefs: unknown[] = [];
  // Armed on «الطلبات»: the pages of signing up come first, and the welcome must not be spent there.
  let armed = false;
  let sent = false;
  await page.route('**/api/assistant-settings/status', (route: Route) => route.fulfill({ json: STATUS }));
  await page.route('**/api/assistant/conversations**', (route: Route) => route.fulfill({ json: { conversations: [] } }));
  // The welcome once; a refresh or the next check finds nothing new.
  await page.route('**/api/assistant/nudges', (route: Route) => {
    const nudges = armed && !sent ? WELCOME : [];
    if (armed) sent = true;
    return route.fulfill({ json: { nudges } });
  });
  await page.route('**/api/assistant/nudges/read', (route: Route) => {
    reads.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/assistant/nudges/prefs', (route: Route) => {
    if (route.request().method() === 'PUT') prefs.push(route.request().postDataJSON());
    return route.fulfill({ json: { enabled: true } });
  });
  return { reads, prefs, arm: () => { armed = true; } };
}

const chat = (page: Page) => page.getByRole('dialog', { name: 'سالم' });

test('desktop: the count and the message on his picture, 7 seconds; opened, his messages as bubbles and seen', async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  const { reads, prefs, arm } = await drawSalem(page);
  await signUpTrial(page, trialEmail('nudges-desktop'), 'فهد صاحب المحل');
  await skipFirstOrderGuide(page);
  arm();
  await page.goto('/orders');
  await expect(page.getByRole('navigation').first()).toBeVisible();

  const launcher = page.getByRole('button', { name: 'اسأل سالم' });
  const count = launcher.locator('[data-nudge-count]');
  const preview = page.locator('[data-ai-fab] [data-nudge-preview]');
  await expect(count).toContainText('4');
  await expect(preview).toContainText('صباح الخير يا فهد');
  await expect(chat(page), 'the chat never opens by itself').toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/desktop-1-count-and-preview.png` });

  // 7 seconds: the message goes, the count stays.
  await expect(preview).toHaveCount(0, { timeout: 10_000 });
  await expect(count).toContainText('4');
  await page.screenshot({ path: `${SHOTS}/desktop-2-count-only.png` });

  await launcher.click();
  await expect(chat(page)).toBeVisible();
  const salem = chat(page).locator('[data-bubble="salem"]');
  await expect(salem.filter({ hasText: 'صباح الخير يا فهد' })).toHaveCount(1);
  await expect(salem.filter({ hasText: 'أمس دخل 2,340 ريال من 7 فواتير' })).toHaveCount(1);
  const link = chat(page).getByRole('link', { name: 'طلب 1045' });
  await expect(link).toHaveAttribute('href', '/orders?q=1045');
  await expect.poll(() => reads.length).toBe(1);
  expect(reads[0]).toEqual({ ids: WELCOME.map((n) => n.id), clicked: false });
  await page.screenshot({ path: `${SHOTS}/desktop-3-in-the-chat.png` });

  // His page: «يراسلني من نفسه», on.
  await chat(page).getByRole('button', { name: 'معلومات سالم' }).click();
  const sw = chat(page).getByRole('switch', { name: 'يراسلني من نفسه' });
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await page.screenshot({ path: `${SHOTS}/desktop-4-switch.png` });
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  // The switch turns at once; its PUT follows it.
  await expect.poll(() => prefs).toEqual([{ enabled: false }]);

  // Closed again: the count is gone, and a refresh brings nothing new.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.getByRole('navigation').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'اسأل سالم' }).locator('[data-nudge-count]')).toHaveCount(0);
});

test('phone: the count and the message on his face in the top bar; pressing the message opens the chat', async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const { reads, arm } = await drawSalem(page);
  await signUpTrial(page, trialEmail('nudges-phone'), 'فهد صاحب المحل');
  await skipFirstOrderGuide(page);
  arm();
  await page.goto('/orders');

  const bar = page.locator('[data-mobile-topbar]');
  await expect(bar.getByRole('button', { name: 'اسأل سالم' }).locator('[data-nudge-count]')).toContainText('4');
  const preview = bar.locator('[data-nudge-preview]');
  await expect(preview).toContainText('صباح الخير يا فهد');
  await page.screenshot({ path: `${SHOTS}/phone-1-count-and-preview.png` });

  await preview.click();
  await expect(chat(page)).toBeVisible();
  await expect(chat(page).locator('[data-bubble="salem"]').filter({ hasText: 'إذا احتجتني بأي شي أنا موجود' })).toHaveCount(1);
  await expect.poll(() => reads.length).toBe(1);
  expect(reads[0].clicked).toBe(true);
  await page.screenshot({ path: `${SHOTS}/phone-2-opened.png` });
});
