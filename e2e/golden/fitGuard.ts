import { expect, type Page } from '@playwright/test';

/**
 * seen-quick-start-and-no-scroll-order-task.md: the screens that are the
 * window's height. The eight sizes the task names, and the check that a page
 * fits one: it scrolls neither way.
 */
export const FIT_SIZES: ReadonlyArray<readonly [number, number]> = [
  [1920, 969], [1536, 730], [1366, 657], [1280, 609], [1024, 704], [820, 1100], [390, 750], [360, 640],
];

export async function expectNoPageScroll(page: Page, what: string): Promise<void> {
  const m = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight, innerHeight, scrollWidth: document.documentElement.scrollWidth, innerWidth,
  }));
  expect(m.scrollHeight, `${what}: the page scrolls down (${m.scrollHeight} of ${m.innerHeight})`).toBeLessThanOrEqual(m.innerHeight);
  expect(m.scrollWidth, `${what}: the page scrolls sideways (${m.scrollWidth} of ${m.innerWidth})`).toBeLessThanOrEqual(m.innerWidth);
}
