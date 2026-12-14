/**
 * «طلب جديد» (seen-help-clips-real-task.md §2, the mockup's steps but the price: 16 s at most): the customer,
 * what comes with them, the cloth from the stock. The shop of customer video 5, in inches.
 */
import type { Helpers } from '../../types';

export async function newOrderClip(h: Helpers): Promise<void> {
  const p = h.page;
  const form = p.getByRole('region', { name: 'إنشاء طلب جديد' });
  const customer = form.getByRole('combobox', { name: 'العميل' });
  await h.cap(0, customer);
  await h.typeIn(customer, 'محمد');
  await h.tap(p.getByRole('listbox', { name: 'العميل' }).getByRole('option').filter({ has: p.getByText('محمد الدوسري', { exact: true }) }).first());
  // The page's own note that the customer's preferences came with them.
  await h.cap(1, form.getByText(/تم تعبئة تفضيلات/).first());
  // The cloth's button by both its names: it says the cloth once one is chosen.
  const fabric = form.getByRole('button', { name: /^(اختر قماش\.\.\.|قطن ياباني أبيض)/ }).first();
  await h.cap(2, fabric);
  await h.tap(fabric);
  await h.tap(p.getByRole('option', { name: /قطن ياباني أبيض/ }).first());
  await h.spot(fabric);
}
