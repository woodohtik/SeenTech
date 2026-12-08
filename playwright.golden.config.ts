import { defineConfig, devices } from '@playwright/test';
import { CONSENT_KEY, CONSENT_VERSION } from './src/lib/consent';

const baseURL = process.env.GOLDEN_BASE_URL || 'http://localhost:3000';

/**
 * The golden paths (seen-stability-guardrails-task.md, phase 1): the day's
 * real work, end to end, against the app built on a LOCAL Supabase with
 * "محل الاختبار الآلي" (e2e/golden/seed.ts) -- each path checks the
 * database, not only the screen. CI's `golden` job starts everything; the
 * paths share one shop, so they run one after another.
 *
 *   npx playwright test -c playwright.golden.config.ts
 */
export default defineConfig({
  // The screenshot/probe runs keep their own folder: a second Playwright run
  // empties test-results/ and the golden failure's screenshot went with it.
  outputDir: process.env.GOLDEN_SCREENS || process.env.GOLDEN_PROBE || process.env.GOLDEN_LAYOUT ? 'test-results-probe' : 'test-results',
  testDir: './e2e/golden',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never', outputFolder: 'playwright-golden-report' }]] : [['list']],
  use: {
    baseURL,
    // A visitor who has read the storage notice and pressed «تمام»: it is a strip over the bottom of
    // every public page until then. The notice itself is path 25, which starts from nothing.
    storageState: {
      cookies: [],
      origins: [{
        origin: new URL(baseURL).origin,
        localStorage: [{ name: CONSENT_KEY, value: JSON.stringify({ version: CONSENT_VERSION, at: '2026-12-07T00:00:00.000Z', choice: { analytics: false, marketing: false } }) }],
      }],
    },
    locale: 'ar-SA',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
