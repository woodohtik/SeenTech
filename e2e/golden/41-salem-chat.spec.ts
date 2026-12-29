import { expect, test, type Page, type Route } from '@playwright/test';
import { signUpTrial, skipFirstOrderGuide, trialEmail } from './trialShop';
import { bubbleTimeProblems } from './bubbleEdges';

// Golden path 41 (seen-assistant-salem-chat-task.md, phase 4): Salem's chat in a new shop. Open «اسأل سالم» (on the
// phone ✦ in the top bar: the whole screen); the yellow note, then the welcome bubble with the shop owner's name;
// a question -- your bubble on one side with ✓, Salem «يكتب…», his reply on the other side in words, one bubble per
// message, with no data list, suggestion or button (seen-salem-employee-task.md, phase 1), ✓✓; then «كيف أضيف عميل»
// ends in «تبي أوريك وين؟», and «ايه» takes you to «العملاء». His profile from his name, and back; a new
// conversation from the header's ⋮ (round 2, item 7). The phone's back button closes the chat.
// CI's test shop has the assistant off and no provider: the status and the replies are drawn here (the same lines
// /api/chat streams), so what is checked is the chat itself, not a model. Shots in golden-screens/salem-chat.

const SHOTS = 'golden-screens/salem-chat';
const STATUS = { isEnabled: true, remaining: 18, dailyLimit: 30, optedIn: true, canOptIn: true, provider: 'openai' };

// What the server sends now: the tool lines, then the whole reply once, cleaned, its messages split by an empty line.
function reply(question: string): string {
  const lines = question.trim() === 'ايه'
    ? [
      { t: 'status', name: 'guidedTour' },
      { t: 'tool', name: 'guidedTour', result: { topic: 'customers_add', action: 'start' } },
      { t: 'text', v: 'أبشر' },
    ]
    : question.includes('عميل')
    ? [
      { t: 'status', name: 'guidedTour' },
      { t: 'tool', name: 'guidedTour', result: { topic: 'customers_add', action: 'offer' } },
      { t: 'text', v: 'ادخل على العملاء واضغط إضافة عميل، اكتب اسمه وجواله واحفظ\n\nتبي أوريك وين؟' },
    ]
    : [
      { t: 'status', name: 'getSalesSummary' },
      { t: 'tool', name: 'getSalesSummary', result: { totalSales: 2340, invoiceCount: 7, appliedStartDate: '2026-12-24', appliedEndDate: '2026-12-24' } },
      { t: 'text', v: 'اليوم دخل 2,340 من 7 فواتير\n\nأمس بنفس الوقت كنا على 960' },
    ];
  return lines.map((l) => JSON.stringify(l)).join('\n') + '\n';
}

async function drawSalem(page: Page) {
  await page.route('**/api/assistant-settings/status', (route: Route) => route.fulfill({ json: STATUS }));
  // Salem's own messages (phase 4) have their golden, 49; here the chat starts with none.
  await page.route('**/api/assistant/nudges**', (route: Route) => route.fulfill({ json: { nudges: [] } }));
  await page.route('**/api/assistant/conversations**', (route: Route) => route.fulfill({ json: { conversations: [] } }));
  await page.route('**/api/chat', async (route: Route) => {
    const body = route.request().postDataJSON() as { messages: Array<{ role: string; content: string }> };
    const question = body.messages.filter((m) => m.role === 'user').at(-1)?.content || '';
    // A moment before the reply, so «يكتب…» is there to see.
    await new Promise((r) => setTimeout(r, 600));
    await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: reply(question) });
  });
}

const chat = (page: Page) => page.getByRole('dialog', { name: 'سالم' });
const bubbles = (page: Page) => chat(page).locator('[data-bubble]');
const launcher = (page: Page, phone: boolean) => (phone
  ? page.locator('[data-mobile-topbar]').getByRole('button', { name: 'اسأل سالم' })
  : page.getByRole('button', { name: 'اسأل سالم' }));

for (const [label, width, height] of [['desktop', 1366, 768], ['phone', 390, 844]] as const) {
  test(`${label}: سالم -- a question, the sales in his words, one bubble per message, «ايه» starts the tour`, async ({ browser }) => {
    test.setTimeout(240_000);
    const phone = label === 'phone';
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await drawSalem(page);
    await signUpTrial(page, trialEmail(`salem-${label}`), 'فهد صاحب المحل');
    await skipFirstOrderGuide(page);
    // «الطلبات»: a page the button is never hidden on (it is on «الوصول السريع» and the form pages).
    await page.goto('/orders');
    await expect(page.getByRole('navigation').first()).toBeVisible();

    // Open: «اسأل سالم» on a computer, ✦ in the top bar on a phone.
    await launcher(page, phone).click();
    await expect(chat(page)).toBeVisible();
    const box = (await chat(page).boundingBox())!;
    if (phone) {
      await expect(chat(page)).toHaveAttribute('data-full-screen', '');
      expect(box.width, 'phone: the whole width').toBeGreaterThanOrEqual(width - 1);
      expect(box.height, 'phone: the whole height').toBeGreaterThanOrEqual(height - 1);
    } else {
      await expect(chat(page)).not.toHaveAttribute('data-full-screen', '');
      expect(box.x + box.width, 'desktop: at the side, where it was').toBeLessThan(width * 0.5);
    }

    // The header: his name and «متصل»; the note first says he is an AI from Seen (seen-salem-employee-task.md,
    // founder question 9), then the welcome with the owner's name.
    const header = chat(page).getByRole('button', { name: 'معلومات سالم' });
    await expect(header).toContainText('سالم');
    await expect(header).toContainText('متصل');
    await expect(chat(page).locator('[data-system-chip]').first()).toContainText('سالم مساعد ذكي من سين، ومحادثتكم خاصة فيك');
    // Phase 2: the box like the founder's picture -- from the left the plus, the box, the camera, the green mic.
    const row = chat(page).locator('[data-composer-row]');
    await expect(row.getByRole('button', { name: 'أرفق' })).toBeVisible();
    await expect(row.getByRole('button', { name: 'الكاميرا' })).toBeVisible();
    const [plusBox, cameraBox] = [(await row.getByRole('button', { name: 'أرفق' }).boundingBox())!, (await row.getByRole('button', { name: 'الكاميرا' }).boundingBox())!];
    expect(plusBox.x, `${label}: the plus on the left`).toBeLessThan(cameraBox.x);
    await expect(bubbles(page).first()).toContainText('هلا فهد صاحب المحل، معك سالم.');
    await page.screenshot({ path: `${SHOTS}/${label}-1-open.png` });

    // No suggestions any more: the question is typed.
    await expect(chat(page).locator('[data-quick-replies]')).toHaveCount(0);
    await chat(page).getByRole('textbox').fill('كم بعنا اليوم؟');
    await chat(page).getByRole('button', { name: 'إرسال' }).click();
    const mine = chat(page).locator('[data-bubble="me"]').last();
    await expect(mine).toContainText('كم بعنا اليوم؟');
    await expect(header).toContainText('يكتب…');
    const salem = chat(page).locator('[data-bubble="salem"]').last();
    // Two messages, two bubbles: the second after «يكتب…».
    await expect(salem).toContainText('أمس بنفس الوقت كنا على 960', { timeout: 20_000 });
    await expect(chat(page).locator('[data-bubble="salem"]').nth(-2)).toContainText('اليوم دخل 2,340 من 7 فواتير');
    // Words only: no data list, no button under it.
    await expect(chat(page).locator('[data-tool-message]')).toHaveCount(0);
    await expect(chat(page).locator('[data-quick-replies]')).toHaveCount(0);
    await expect(mine.locator('[data-ticks]')).toHaveAttribute('data-ticks', 'read');
    await expect(header).toContainText('متصل');
    // Yours on one side, his on the other.
    const [m, s] = [(await mine.boundingBox())!, (await salem.boundingBox())!];
    expect(Math.abs((m.x + m.width / 2) - (s.x + s.width / 2)), `${label}: the two sides`).toBeGreaterThan(20);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${label}: nothing sideways`).toBe(true);
    await page.screenshot({ path: `${SHOTS}/${label}-2-card.png` });
    // seen-salem-chat-buttons-task.md, phase 1: in every bubble the time is 4px or more inside and on no word --
    // the welcome, your question, his reply with its data lines; light and dark; and at 320 on the phone.
    expect(await bubbleTimeProblems(chat(page)), `${label}: the times`).toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await bubbleTimeProblems(chat(page)), `${label} dark: the times`).toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });
    if (phone) {
      await page.setViewportSize({ width: 320, height });
      expect(await bubbleTimeProblems(chat(page)), '320: the times').toEqual([]);
      await page.setViewportSize({ width, height });
    }

    // His profile from his name, and back.
    await header.click();
    await expect(chat(page).getByRole('heading', { name: 'سالم' })).toBeFocused();
    await expect(chat(page)).toContainText('مساعد ذكي في سين');
    // seen-salem-employee-task.md, phase 2: «نبذة» and «عن سالم», like the founder's picture.
    await expect(chat(page)).toContainText('سالم مساعد ذكي من سين، مو شخص');
    await page.screenshot({ path: `${SHOTS}/${label}-3-profile.png` });
    await chat(page).getByRole('button', { name: 'ارجع للمحادثة' }).click();
    await expect(header).toBeFocused();

    // seen-salem-employee-task.md, phase 2: one conversation goes on -- the header's ⋮ has search and about
    // Salem only, and there is no past-conversations button.
    await chat(page).getByRole('button', { name: 'خيارات المحادثة' }).click();
    await expect(chat(page).getByRole('menu', { name: 'خيارات المحادثة' })).toBeVisible();
    await expect(chat(page).getByRole('menuitem')).toHaveText(['بحث في المحادثة', 'معلومات سالم']);
    await page.screenshot({ path: `${SHOTS}/${label}-3b-menu.png` });
    await page.keyboard.press('Escape');
    await expect(chat(page).getByRole('button', { name: 'المحادثات السابقة' })).toHaveCount(0);

    // «كيف أضيف عميل» ends in «تبي أوريك وين؟» -- words, no buttons -- and «ايه» starts the tour.
    await chat(page).getByRole('textbox').fill('كيف أضيف عميل جديد؟');
    await chat(page).getByRole('button', { name: 'إرسال' }).click();
    await expect(chat(page).locator('[data-bubble="salem"]').last()).toContainText('تبي أوريك وين؟', { timeout: 20_000 });
    await expect(chat(page).locator('[data-quick-replies]')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/${label}-4-tour.png` });
    await chat(page).getByRole('textbox').fill('ايه');
    await chat(page).getByRole('button', { name: 'إرسال' }).click();
    await expect(page).toHaveURL(/\/customers/, { timeout: 20_000 });
    await page.screenshot({ path: `${SHOTS}/${label}-5-customers.png` });
    // The tour's card covers the page while it shows: closed with its own ×. The card can come a moment after the
    // page (it waited for the step's element), so this tries until the tour is gone.
    const tourClose = page.locator('.driver-popover-close-btn');
    await expect(async () => {
      if (await tourClose.isVisible()) await tourClose.click();
      await expect(page.locator('body.driver-active')).toHaveCount(0, { timeout: 1_000 });
    }).toPass({ timeout: 20_000 });

    if (phone) {
      // The phone's back button closes the chat, as it closes any open chat, and stays on «العملاء».
      await launcher(page, phone).click();
      await expect(chat(page)).toBeVisible();
      await page.goBack();
      await expect(chat(page)).toHaveCount(0);
      await expect(page).toHaveURL(/\/customers/);
    }
  });
}
