import { describe, expect, it } from 'vitest';
import { deliveryNoteHtml } from './deliveryNoteDocument';

// seen-open-verticals-task.md, wave 3 (item 6): a partial delivery note.
const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k);

describe('deliveryNoteHtml', () => {
  const doc = deliveryNoteHtml(t, {
    shopName: 'مصنع <الزي>', orderNumber: 9, customerName: 'مدرسة', number: 2, deliveredAt: '2026-11-29T10:00:00Z', receivedBy: 'أمين', note: null, locale: 'ar',
    lines: [{ name: 'قميص', size: 'S', qty: 5, left: 0 }, { name: 'قميص', size: 'M', qty: 10, left: 4 }],
  });
  it('the shop, the order, the note number and who received it', () => {
    expect(doc).toContain('مصنع &lt;الزي&gt;');
    expect(doc).toContain('orders.deliveries.print_title:2,9');
    expect(doc).toContain('أمين');
  });
  it('each line and size with what was delivered and what is left', () => {
    expect(doc).toContain('<td>قميص</td><td dir="ltr">M</td><td style="text-align:center">10</td><td style="text-align:center">4</td>');
  });
});
