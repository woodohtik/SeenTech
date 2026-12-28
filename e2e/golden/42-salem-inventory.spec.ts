import { expect, test, type Page, type Route } from '@playwright/test';
import { signUpTrial, skipFirstOrderGuide, trialEmail } from './trialShop';
import { bubbleTimeProblems } from './bubbleEdges';

// Golden path 42 (seen-salem-actions-inventory-task.md, phase 5): Salem adds to the inventory, and the employee saves.
//  1. «ضيف قماش…» without a price -> Salem asks -> the answer -> the draft as words, its buttons under the bubble
//     (seen-salem-chat-buttons-task.md) -> «احفظ» pressed twice -> your «احفظ», then «تم، انضاف…» -> one item on
//     «المخزون» (saved for real, from the page, with the owner's own session).
//  2. A 30-row file with 3 bad rows on the paperclip -> the bubble shows the file -> its rows as words, «أضف 27 صنف»
//     under it -> «تم، انضاف 27 صنف.».
// CI's test shop has no AI provider: Salem's replies are drawn here (the lines /api/chat streams), so what is checked
// is the cards and the saves, not a model. Shots in golden-screens/salem-inventory.

const SHOTS = 'golden-screens/salem-inventory';
const STATUS = { isEnabled: true, remaining: 18, dailyLimit: 30, optedIn: true, canOptIn: true, provider: 'openai' };
const FABRIC = 'ياباني أبيض تجربة';
const DRAFT = {
  name: FABRIC, kind: 'fabric', unit: 'roll', rollContent: 30, contentUnit: 'yard', pricePerUnit: 45,
  openingQuantity: 4, taxType: 'exclusive', minThreshold: 0,
};

function reply(question: string): string {
  const file = /رقم الملف: ([^\]]+)\]/.exec(question)?.[1];
  const lines = file
    ? [
      { t: 'tool', name: 'draftInventoryImport', result: { ready: true, fileId: file, columnOverrides: {}, defaults: {}, skipInvalid: true } },
      { t: 'text', v: 'فيه 27 سطر سليم و3 ما تنضاف. جهزته لك، راجعه واضغط أضف.' },
    ]
    : question.trim() === '45'
      ? [
        { t: 'tool', name: 'draftInventoryItem', result: { ready: true, missing: [], duplicates: [], supplier: null, draft: DRAFT } },
        { t: 'text', v: 'جهزته لك، راجعه واضغط احفظ.' },
      ]
      : [
        { t: 'tool', name: 'draftInventoryItem', result: { ready: false, missing: ['pricePerUnit'], duplicates: [], supplier: null, draft: { ...DRAFT, pricePerUnit: undefined } } },
        { t: 'text', v: 'بكم تبيعه؟' },
      ];
  return lines.map((l) => JSON.stringify(l)).join('\n') + '\n';
}

async function drawSalem(page: Page, asked: string[]) {
  await page.route('**/api/assistant-settings/status', (route: Route) => route.fulfill({ json: STATUS }));
  await page.route('**/api/assistant/conversations**', (route: Route) => route.fulfill({ json: { conversations: [] } }));
  await page.route('**/api/assistant/card-outcome', (route: Route) => route.fulfill({ status: 204, body: '' }));
  await page.route('**/api/chat', async (route: Route) => {
    const body = route.request().postDataJSON() as { messages: Array<{ role: string; content: string }> };
    const question = body.messages.filter((m) => m.role === 'user').at(-1)?.content || '';
    asked.push(question);
    await new Promise((r) => setTimeout(r, 300));
    await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: reply(question) });
  });
}

/** 30 rows: 27 and 28 without a price, 30 with 29's SKU (both priced, so 30 is a duplicate in the file) -- 27 to add.
 *  A row without a price is refused before its SKU is counted: the duplicate needs two good rows. */
function thirtyRows(): Buffer {
  const lines = ['الاسم,سعر البيع,التصنيف,SKU'];
  for (let i = 1; i <= 30; i++) {
    lines.push(`ثوب تجربة ${i},${i === 27 || i === 28 ? '' : 100 + i},جاهز,${i >= 29 ? '55500' : ''}`);
  }
  return Buffer.from(lines.join('\n'), 'utf8');
}

const chat = (page: Page) => page.getByRole('dialog', { name: 'سالم' });
const launcher = (page: Page, phone: boolean) => (phone
  ? page.locator('[data-mobile-topbar]').getByRole('button', { name: 'اسأل سالم' })
  : page.getByRole('button', { name: 'اسأل سالم' }));

async function ask(page: Page, text: string) {
  await chat(page).getByRole('textbox').fill(text);
  await chat(page).getByRole('button', { name: 'إرسال' }).click();
}

for (const [label, width, height] of [['desktop', 1366, 768], ['phone', 390, 844]] as const) {
  test(`${label}: سالم -- a fabric with no price, then a 30-row file`, async ({ browser }) => {
    test.setTimeout(300_000);
    const phone = label === 'phone';
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const asked: string[] = [];
    await drawSalem(page, asked);
    await signUpTrial(page, trialEmail(`salem-inv-${label}`), 'فهد صاحب المحل');
    await skipFirstOrderGuide(page);
    await page.goto('/orders');
    await expect(page.getByRole('navigation').first()).toBeVisible();
    await launcher(page, phone).click();
    await expect(chat(page)).toBeVisible();

    // 1. Missing the price: Salem asks, no card yet.
    await ask(page, `ضيف قماش ${FABRIC}، الرول 30 ياردة، عندي 4 رولات`);
    const salem = () => chat(page).locator('[data-bubble="salem"]').last();
    await expect(salem()).toContainText('بكم تبيعه؟', { timeout: 20_000 });
    await expect(chat(page).getByRole('button', { name: 'احفظ' })).toHaveCount(0);

    // The answer: the draft as words, no button in the bubble; «احفظ» «عدّل» «إلغاء» under it. Nothing saved yet.
    await ask(page, '45');
    await expect(salem()).toContainText('جهزته لك، راجعه واضغط احفظ.', { timeout: 20_000 });
    const buttons = chat(page).getByRole('group', { name: 'وش تسوي بالمسودة؟' });
    const save = buttons.getByRole('button', { name: 'احفظ' });
    await expect(save).toBeEnabled();
    await expect(salem()).toContainText(FABRIC);
    // None of the draft's buttons in the bubble (the bubble's own «خيارات الرسالة» stays).
    await expect(salem().getByRole('button', { name: /^(احفظ|عدّل|إلغاء)$/ })).toHaveCount(0);
    expect(await bubbleTimeProblems(chat(page)), `${label}: the times`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${label}: nothing sideways`).toBe(true);
    await page.screenshot({ path: `${SHOTS}/${label}-1-draft.png` });

    // Twice, fast: one item. Your «احفظ», Salem «يكتب…», and «تم، انضاف» only once the save is done.
    await save.dblclick();
    await expect(chat(page).locator('[data-bubble="me"]').last()).toContainText('احفظ');
    await expect(salem()).toContainText(`تم، انضاف «${FABRIC}» للمخزون.`, { timeout: 20_000 });
    // One «احفظ» from you (the bubble's text also holds its time, so no ^ here; your other messages have no «احفظ»).
    await expect(chat(page).locator('[data-bubble="me"]').filter({ hasText: 'احفظ' })).toHaveCount(1);
    await expect(buttons).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/${label}-2-saved.png` });
    // The first fabric's «مبروك» (seen-celebrations) opens over the panel: «لاحقاً», so the next shots show the cards.
    const later = page.getByRole('button', { name: 'لاحقاً' });
    if (await later.isVisible().catch(() => false)) await later.click();

    // 2. The file: the bubble shows its name; Salem got the summary with 5 rows, not all 30.
    await chat(page).locator('[data-attach-input]').setInputFiles({ name: 'أصناف-تجربة.csv', mimeType: 'text/csv', buffer: thirtyRows() });
    await expect(chat(page).locator('[data-bubble="me"]').last()).toContainText('أصناف-تجربة.csv', { timeout: 20_000 });
    const add = chat(page).getByRole('button', { name: 'أضف 27 صنف' });
    await expect(add).toBeVisible({ timeout: 20_000 });
    const summary = asked.at(-1) || '';
    expect(summary).toContain('ثوب تجربة 5');
    expect(summary, 'only the first 5 rows go to Salem').not.toContain('ثوب تجربة 6');
    expect(asked.some((q) => q.includes('ثوب تجربة 20')), 'the rows never leave the page').toBe(false);
    await add.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/${label}-3-import.png` });
    await expect(salem()).toContainText('يضيف 27 صنف');
    await expect(salem().getByRole('button', { name: 'أضف 27 صنف' })).toHaveCount(0);
    await add.click();
    await expect(salem()).toContainText('تم، انضاف 27 صنف.', { timeout: 60_000 });
    await page.screenshot({ path: `${SHOTS}/${label}-4-imported.png` });

    // The fabric and the file's items are on «المخزون».
    await chat(page).getByRole('button', { name: 'افتح المخزون' }).last().click();
    await expect(page).toHaveURL(/\/inventory/, { timeout: 20_000 });
    if (phone && await chat(page).isVisible().catch(() => false)) await page.keyboard.press('Escape');
    if (phone) await page.locator('[data-mobile-topbar]').getByRole('button', { name: 'بحث' }).click();
    const search = page.getByPlaceholder(/البحث في المخزون/).filter({ visible: true }).first();
    await search.fill(FABRIC);
    // «المخزون» keeps a hidden copy of the list for the other width: only what is shown counts.
    await expect(page.getByText(FABRIC).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    // One item, not two, for the double press.
    await expect(page.getByText(FABRIC, { exact: true }).filter({ visible: true })).toHaveCount(1);
    await search.fill('ثوب تجربة 29');
    await expect(page.getByText('ثوب تجربة 29').filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ path: `${SHOTS}/${label}-5-inventory.png` });
  });
}
