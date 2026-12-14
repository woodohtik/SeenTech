/**
 * «العملاء» (seen-help-clips-real-task.md §2): the measures in inches, the guard's warning on an odd one, and
 * the number put right. The shop of customer video 4. The page opens before the clip's first step: the
 * «إضافة عميل جديد» press is not in it.
 */
import type { Helpers } from '../../types';

export async function customersClip(h: Helpers): Promise<void> {
  const p = h.page;
  await h.tap(p.getByRole('button', { name: 'إضافة عميل جديد' }).first());
  const form = p.locator('form[data-customer-form]');
  // A measure's label: «الكتف» on the wide row (the number is in the label on a phone's).
  const measure = (name: string) => form.getByLabel(new RegExp(`^(\\d+\\.\\s*)?${name}\\*?$`));
  const length = measure('الطول');
  await length.waitFor({ timeout: 20_000 });
  await h.cap(0, length);
  await h.typeIn(length, '58');
  await h.typeIn(measure('الكتف'), '18.5');
  // A length of 5 inches: the guard warns once the field is left (useMeasureGuard).
  await h.cap(1, length);
  await h.typeIn(length, '5');
  await length.blur();
  const mark = form.locator('[data-guard-mark]').first();
  await mark.waitFor({ state: 'visible', timeout: 10_000 });
  await h.tap(mark);
  const warning = p.locator('[data-guard-popover]').first();
  await warning.waitFor({ state: 'visible', timeout: 10_000 });
  await h.spot(warning);
  await h.pause(1500);
  await h.cap(2, length);
  await h.typeIn(length, '58');
  await length.blur();
  await h.spot(length);
}
