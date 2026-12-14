/**
 * «الطلبات» (seen-help-clips-real-task.md §2): the status filter and the order it brings, the search, and the
 * card's own status button. The shop of customer video 6: its third order is ready.
 */
import type { Helpers } from '../../types';

export async function ordersClip(h: Helpers): Promise<void> {
  const p = h.page;
  const status = p.getByRole('button', { name: /^كل الحالات/ }).first();
  await h.cap(0, status);
  await h.tap(status);
  await h.tap(p.getByRole('option', { name: 'جاهز للاستلام', exact: true }));
  // The ready order's own status button: what the filter brought.
  const card = p.locator('div.group').filter({ has: p.getByText('سعد القحطاني', { exact: true }) }).first();
  const its = card.getByRole('button', { name: /جاهز للاستلام/ }).first();
  await h.spot(its);
  const search = p.getByPlaceholder('ابحث برقم الطلب أو اسم العميل...');
  await h.cap(1, search);
  await h.typeIn(search, 'سعد');
  // Its status button opens «تحديث الحالة» under it (a menu taller than the screen: the button stays lit, not the menu).
  await h.cap(2, its);
  await h.tap(its);
  await p.getByText('تحديث الحالة', { exact: true }).first().waitFor({ timeout: 10_000 });
  await h.spot(its);
}
