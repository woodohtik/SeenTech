/**
 * «الصندوق» (seen-help-clips-real-task.md §2): open the shift with the drawer's amount, where a withdrawal or a
 * deposit goes («حركة الدرج النقدية»), and the close. The shop of customer video 7: its shift is closed.
 */
import type { Helpers } from '../../types';

export async function cashClip(h: Helpers): Promise<void> {
  const p = h.page;
  const openShift = p.getByRole('button', { name: 'افتح الوردية', exact: true });
  await h.cap(0, openShift);
  await h.tap(openShift);
  const opening = p.getByRole('spinbutton', { name: 'رصيد الصندوق الافتتاحي (كاش)' });
  await h.spot(opening);
  await h.typeIn(opening, String(h.demo.openingCash));
  await h.tap(p.getByRole('button', { name: 'تأكيد وفتح الوردية' }));
  // Pointed at, not opened: its window sits across the page, out of the clip's one cut.
  const drawerButton = p.getByRole('button', { name: 'حركة الدرج النقدية' }).first();
  await h.cap(1, drawerButton);
  await h.scrollTo(drawerButton);
  const closeShift = p.getByRole('button', { name: 'إغلاق الوردية' }).first();
  await h.cap(2, closeShift);
  await h.tap(closeShift);
  const close = p.getByRole('dialog', { name: 'إغلاق الوردية' });
  await h.spot(close.getByRole('spinbutton').first());
}
