import { expect, test } from '@playwright/test';
import { db } from './db';

// Golden path 19 (seen-seo-home-landing-pages-task.md phase 4,
// seen-trust-compliance-task.md phase 5): «احجز عرضاً» used to show its
// success without sending anything. Now the form reaches POST /api/leads, a
// row lands in public.leads, and only then the success shows. A waiting
// page's «سجل اهتمامك» keeps its city and kind of work; a wrong one is refused.
const phone = () => `05${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
const sent: string[] = [];

test.afterAll(async () => {
  if (sent.length) await db().from('leads').delete().in('phone', sent);
});

test('the landing form sends a demo request, and says so only once it is saved', async ({ page }) => {
  const mobile = phone();
  sent.push(mobile);
  await page.goto('/');
  const form = page.frameLocator('iframe').locator('#leadForm');
  await form.locator('#name').fill('محل الفحص الذهبي');
  await form.locator('#phone').fill(mobile);
  await form.locator('#activity').selectOption({ label: 'كنب وستائر' });
  await form.getByRole('button', { name: 'احجز العرض' }).click();
  await expect(form.getByText('تم استلام طلبك ✦')).toBeVisible({ timeout: 20_000 });
  const { data } = await db().from('leads').select('source, status, business_type, privacy_version').eq('phone', mobile);
  expect(data).toHaveLength(1);
  expect(data![0]).toMatchObject({ source: 'landing_demo', status: 'new', business_type: 'curtains' });
  expect(data![0].privacy_version).toBeTruthy();
});

test('a waiting-page sign-up keeps its city and kind of work; the same phone again updates it; a wrong one is refused', async ({ request }) => {
  const mobile = phone();
  sent.push(mobile);
  const body = { kind: 'waitlist_curtains', name: 'ستائر الفحص', phone: mobile, city: 'جدة', interest: 'upholstery', website: '' };
  expect((await request.post('/api/leads', { data: body })).status()).toBe(200);
  expect((await request.post('/api/leads', { data: { ...body, city: 'مكة' } })).status()).toBe(200);
  const { data } = await db().from('leads').select('source, status, city, interest').eq('phone', mobile);
  expect(data).toEqual([{ source: 'waitlist_curtains', status: 'waitlist', city: 'مكة', interest: 'upholstery' }]);
  expect((await request.post('/api/leads', { data: { ...body, interest: 'abayas' } })).status()).toBe(400);
  expect((await request.post('/api/leads', { data: { ...body, phone: '0112345678' } })).status()).toBe(400);
});
