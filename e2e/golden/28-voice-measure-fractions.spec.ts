import { expect, test } from '@playwright/test';
import { CUSTOMER } from './fixtures';
import { signIn } from './helpers';

// seen-voice-measure-fractions-task.md: «تعبئة المقاسات بالصوت» end to end, with a stand-in for the
// microphone -- the recognizer answers with the readings a browser writes, the likeliest first.
//   - «57 ونص» in the second reading fills 57 ½ (the first reading is no number);
//   - «24 وثلث» asks again, and shows what was heard (decision 2: a quarter is the finest step, no guess);
//   - «24 الا ربع» on the new try fills 23 ¾ (decision 1).
// What the microphone itself hears is the founder's trial on staging: no test can say a word.
const READINGS = [['سبعة وخمسين ونسخة', '57 ونص'], ['24 وثلث'], ['24 الا ربع']];

test('the voice wizard: a half from the second reading, «وثلث» asks again and shows what was heard, «إلا ربع» is a quarter less', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript((readings: string[][]) => {
    const w = window as unknown as Record<string, unknown>;
    const queue = readings.map((r) => [...r]);
    w.__voiceAsked = [];
    class StandInRecognition {
      lang = ''; continuous = false; interimResults = false; maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null; onerror: ((e: unknown) => void) | null = null; onend: (() => void) | null = null;
      start() {
        (w.__voiceAsked as number[]).push(this.maxAlternatives);
        const said = queue.shift();
        setTimeout(() => {
          // The recognizer's own list is array-like, not an array.
          const list: Record<string, unknown> = { length: said?.length ?? 0 };
          said?.forEach((transcript, i) => { list[i] = { transcript }; });
          if (said) this.onresult?.({ results: { 0: list, length: 1 } });
          this.onend?.();
        }, 150);
      }
      abort() {}
    }
    w.SpeechRecognition = StandInRecognition;
    w.webkitSpeechRecognition = StandInRecognition;
    // The spoken prompt ends at once: a test machine has no voice, and may never say it has finished.
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { speak: (u: { onend?: (() => void) | null }) => { setTimeout(() => u.onend?.(), 0); }, cancel() {}, getVoices: () => [] },
    });
  }, READINGS);

  await signIn(page, 'owner');
  await page.goto(`/orders/new?from=orders&customerId=${CUSTOMER.id}`, { waitUntil: 'domcontentloaded' });
  const form = page.locator('[data-tailoring-order-form]');
  await expect(form.locator('[data-order-row]').first()).toBeVisible({ timeout: 20_000 });
  await form.locator('#order-item-0-measure').click();
  const piece = page.getByRole('region', { name: /^المقاسات والتفضيلات: / });
  await expect(piece).toBeVisible();
  await piece.locator('[data-measure-views]').getByRole('tab', { name: /^بيانات(\s*\(|$)/ }).click();
  const field = (key: string) => piece.locator(`[data-measure-fields] #mfit-${key}`);
  await expect(field('length')).toBeVisible();
  // Whatever an earlier path left on the customer: the third field is not this path's to change.
  const sleeveBefore = await field('sleeve').inputValue();

  await piece.locator('[data-measure-voice]').click();
  await expect(page.getByRole('heading', { name: 'تعبئة المقاسات بالصوت' })).toBeVisible();

  // «الطول»: the first reading is no number, the second is «57 ونص».
  await expect(page.getByText(/✓.*57 ½/)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('[data-voice-heard]')).toHaveCount(0);

  // «الكتف»: a third is not a step. It asks again, with what was heard under the message.
  const heard = page.locator('[data-voice-heard]');
  await expect(heard).toHaveText('سمعت: "24 وثلث"', { timeout: 10_000 });
  await expect(page.getByText('لم أسمع/أفهم شيئاً، حاول مرة أخرى')).toBeVisible();
  await page.getByRole('button', { name: 'حاول مرة أخرى' }).click();
  await expect(page.getByText(/✓.*23 ¾/)).toBeVisible({ timeout: 10_000 });
  await expect(heard).toHaveCount(0);

  // The third field is asked with nothing to hear: the wizard waits. Close it.
  await expect(page.getByText(/✓.*23 ¾/)).toBeHidden({ timeout: 10_000 });
  await page.getByRole('button', { name: 'إلغاء' }).last().click();
  await expect(page.getByRole('heading', { name: 'تعبئة المقاسات بالصوت' })).toBeHidden();

  // The two measurements are on the piece's page, to the quarter; the third was left alone.
  expect((await field('length').inputValue()).trim()).toMatch(/^57( ½|\.5)$/);
  expect((await field('shoulder').inputValue()).trim()).toMatch(/^23( ¾|\.75)$/);
  expect(await field('sleeve').inputValue()).toBe(sleeveBefore);
  // Every listening asked the recognizer for five readings.
  const asked = await page.evaluate(() => (window as unknown as { __voiceAsked: number[] }).__voiceAsked);
  expect(asked.length).toBeGreaterThanOrEqual(3);
  expect(new Set(asked)).toEqual(new Set([5]));
});
