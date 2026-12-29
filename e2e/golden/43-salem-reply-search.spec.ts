import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { signUpTrial, skipFirstOrderGuide, trialEmail } from './trialShop';

// Golden path 43 (seen-salem-chat-round2-task.md, phase 5): replying, searching and deleting in Salem's chat.
// A question; then reply to Salem's answer -- on a computer from the bubble's arrow and «رد», on a phone by
// swiping his bubble left -- the bar above the input, and your bubble with the quote, which goes back to the
// original. Search from the header's ⋮: «1 من 1» and the match marked; Escape (the phone's back button)
// closes the search first. seen-salem-employee-task.md, phase 2: one conversation goes on -- opening the chat
// carries on with the last one, and «مسح المحادثة» in Salem's profile clears it. The status and replies are
// drawn (as in 41).

const SHOTS = 'golden-screens/salem-round2';
const STATUS = { isEnabled: true, remaining: 18, dailyLimit: 30, optedIn: true, canOptIn: true, provider: 'openai' };

function reply(question: string): string {
  const lines = question.includes('أحمد')
    ? [{ t: 'text', v: 'طلب أحمد رقم 151، موعده بكرة.' }]
    : [
      { t: 'status', name: 'getPendingOrders' },
      { t: 'tool', name: 'getPendingOrders', result: { orders: [
        { customer_name: 'أحمد', order_number: 151, status: 'sewing' },
        { customer_name: 'خالد', order_number: 152, status: 'cutting' },
      ] } },
      { t: 'text', v: 'عندك طلبين متأخرين، طلب 151 لأحمد وطلب 152 لخالد.' },
    ];
  return lines.map((l) => JSON.stringify(l)).join('\n') + '\n';
}

async function drawSalem(page: Page, sent: Array<Record<string, unknown>>) {
  let conversations = [
    { id: '7c0e0000-0000-4000-8000-000000000001', title: 'كم بعنا أمس؟', updatedAt: new Date().toISOString(), lastMessage: { role: 'assistant', text: 'بعتوا أمس 1,200 ريال.' } },
  ];
  await page.route('**/api/assistant-settings/status', (route: Route) => route.fulfill({ json: STATUS }));
  // Salem's own messages (phase 4) have their golden, 49; here the chat starts with none.
  await page.route('**/api/assistant/nudges**', (route: Route) => route.fulfill({ json: { nudges: [] } }));
  await page.route('**/api/assistant/conversations**', async (route: Route) => {
    if (route.request().method() === 'DELETE') {
      conversations = [];
      return route.fulfill({ status: 204, body: '' });
    }
    const one = /\/conversations\/([^/?]+)/.exec(route.request().url());
    if (one) {
      const at = Date.now() - 86_400_000;
      return route.fulfill({ json: { id: decodeURIComponent(one[1]), messages: [
        { role: 'user', content: 'كم بعنا أمس؟', at },
        { role: 'assistant', id: 'r0', content: 'بعتوا أمس 1,200 ريال.', at },
      ] } });
    }
    return route.fulfill({ json: { conversations } });
  });
  await page.route('**/api/chat', async (route: Route) => {
    const body = route.request().postDataJSON() as { messages: Array<{ role: string; content: string }> };
    sent.push(body);
    const question = body.messages.filter((m) => m.role === 'user').at(-1)?.content || '';
    await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: reply(question) });
  });
}

const chat = (page: Page) => page.getByRole('dialog', { name: 'سالم' });
const launcher = (page: Page, phone: boolean) => (phone
  ? page.locator('[data-mobile-topbar]').getByRole('button', { name: 'اسأل سالم' })
  : page.getByRole('button', { name: 'اسأل سالم' }));

/** A finger's swipe: pointer events with pointerType touch (the chat ignores the mouse for swipes). */
async function swipe(target: Locator, dx: number) {
  const b = (await target.boundingBox())!;
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  const at = (clientX: number) => ({ pointerType: 'touch', pointerId: 7, isPrimary: true, clientX, clientY: y, bubbles: true });
  await target.dispatchEvent('pointerdown', at(x));
  for (let i = 1; i <= 6; i++) await target.dispatchEvent('pointermove', at(x + (dx * i) / 6));
  await target.dispatchEvent('pointerup', at(x + dx));
}

for (const [label, width, height] of [['desktop', 1366, 768], ['phone', 390, 844]] as const) {
  test(`${label}: سالم -- the conversation goes on, reply to a message, search, clear it`, async ({ browser }) => {
    test.setTimeout(240_000);
    const phone = label === 'phone';
    const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: phone })).newPage();
    const sent: Array<Record<string, unknown>> = [];
    await drawSalem(page, sent);
    await signUpTrial(page, trialEmail(`salem-r2-${label}`), 'فهد صاحب المحل');
    await skipFirstOrderGuide(page);
    await page.goto('/orders');
    await expect(page.getByRole('navigation').first()).toBeVisible();
    await launcher(page, phone).click();
    await expect(chat(page)).toBeVisible();
    // The last conversation carries on.
    await expect(chat(page).locator('[data-bubble="salem"]').filter({ hasText: 'بعتوا أمس 1,200 ريال.' })).toHaveCount(1, { timeout: 15_000 });

    // A question, and Salem's answer with its data as lines.
    await chat(page).getByRole('textbox').fill('وش الطلبات المتأخرة؟');
    await chat(page).getByRole('button', { name: 'إرسال' }).click();
    // His answer, found by its words: after the next reply, «last» would be another bubble.
    const salem = chat(page).locator('[data-bubble="salem"]').filter({ hasText: 'عندك طلبين متأخرين' });
    await expect(salem).toHaveCount(1, { timeout: 20_000 });
    // seen-salem-employee-task.md, phase 1: the names in his words, no data list.
    await expect(salem).toContainText('أحمد');
    await expect(chat(page).locator('[data-tool-message]')).toHaveCount(0);

    // Reply to it: the arrow and «رد» on a computer, a swipe left on a phone.
    if (phone) {
      await swipe(salem, -90);
    } else {
      await salem.hover();
      await salem.getByRole('button', { name: 'خيارات الرسالة' }).click();
      await expect(chat(page).getByRole('menu', { name: 'خيارات الرسالة' })).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/${label}-1-menu.png` });
      // «رد» alone: «رد مفيد» and «رد مو مفيد» (the rating) are in the same menu.
      await chat(page).getByRole('menuitem', { name: 'رد', exact: true }).click();
    }
    const bar = chat(page).locator('[data-reply-bar]');
    await expect(bar).toContainText('سالم');
    await expect(bar).toContainText('عندك طلبين متأخرين');
    await expect(chat(page).getByRole('textbox')).toBeFocused();
    await page.screenshot({ path: `${SHOTS}/${label}-2-reply-bar.png` });

    await chat(page).getByRole('textbox').fill('وش رقم طلب أحمد؟');
    await chat(page).getByRole('button', { name: 'إرسال' }).click();
    await expect(chat(page).locator('[data-bubble="salem"]').last()).toContainText('طلب أحمد رقم 151', { timeout: 20_000 });
    await expect(bar).toHaveCount(0);
    expect((sent.at(-1) as { quote?: { role: string; text: string } }).quote).toEqual({ role: 'assistant', text: expect.stringContaining('عندك طلبين متأخرين') });
    const mine = chat(page).locator('[data-bubble="me"]').last();
    const quote = mine.locator('[data-quote]');
    await expect(quote).toContainText('عندك طلبين متأخرين');
    await page.screenshot({ path: `${SHOTS}/${label}-3-quote.png` });
    await quote.click();
    await expect(salem).toHaveAttribute('data-flash', '');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${label}: nothing sideways`).toBe(true);

    // Search from ⋮.
    await chat(page).getByRole('button', { name: 'خيارات المحادثة' }).click();
    await chat(page).getByRole('menuitem', { name: 'بحث في المحادثة' }).click();
    const search = chat(page).getByRole('searchbox');
    await expect(search).toBeFocused();
    await search.fill('خالد');
    await expect(chat(page).getByRole('search')).toContainText('1 من 1');
    await expect(chat(page).locator('mark[data-current]')).toHaveText('خالد');
    await page.screenshot({ path: `${SHOTS}/${label}-4-search.png` });
    // Closing goes innermost first: the search, and the chat stays.
    if (phone) await page.goBack();
    else await page.keyboard.press('Escape');
    await expect(search).toHaveCount(0);
    await expect(chat(page)).toBeVisible();
    await expect(chat(page).locator('mark[data-hit]')).toHaveCount(0);

    // One conversation goes on: no past ones. «مسح المحادثة» in his profile clears it, after asking.
    await expect(chat(page).getByRole('button', { name: 'المحادثات السابقة' })).toHaveCount(0);
    await chat(page).getByRole('button', { name: 'معلومات سالم' }).first().click();
    await page.screenshot({ path: `${SHOTS}/${label}-5-profile.png` });
    await chat(page).getByRole('button', { name: 'مسح المحادثة' }).click();
    await page.getByRole('button', { name: 'احذف المحادثة', exact: true }).click();
    await expect(chat(page).getByRole('textbox')).toBeVisible();
    await expect(chat(page).locator('[data-bubble="me"]')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/${label}-6-cleared.png` });
  });
}
