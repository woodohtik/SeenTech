import { describe, expect, it } from 'vitest';
import { deliveryReceiptHtml } from './deliveryReceiptDocument';

// seen-open-verticals-task.md, wave 2 (item 7): the signed delivery receipt.
const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k);

describe('deliveryReceiptHtml', () => {
  const doc = deliveryReceiptHtml(t, {
    shopName: 'محل <تنجيد>', orderNumber: 17, customerName: 'محمد',
    lines: [{ name: 'كنب', quantity: 1 }, { name: 'ستارة', quantity: 2 }],
    signedBy: 'محمد العميل', signedAt: '2026-11-28T17:00:00Z', signatureUrl: 'https://x/sig.jpg', locale: 'ar',
  });
  it("the shop, the order, each line and its quantity, who signed", () => {
    expect(doc).toContain('محل &lt;تنجيد&gt;');
    expect(doc).toContain('orders.receipt.order_no:17');
    expect(doc).toContain('كنب');
    expect(doc).toContain('ستارة');
    expect(doc).toContain('محمد العميل');
  });
  it('the signature as an image, nothing else from outside', () => {
    expect(doc).toContain('<img src="https://x/sig.jpg"');
    expect(doc).not.toContain('<script');
  });
});
