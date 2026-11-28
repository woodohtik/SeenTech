import { describe, expect, it } from 'vitest';
import { orderSchema } from '../lib/validations';
import { lineToServerItem } from './tailoringOrder';

// seen-open-verticals-task.md, wave 1 (shared item 5): a service on a
// tailoring order -- an alteration, the urgent fee -- has no fabric.
const base = { customerId: 'c1', status: 'new', paidAmount: 0, paymentMethod: 'cash', deliveryDate: '2027-01-01' };

describe('a service line on the order form', () => {
  it('needs no fabric, and keeps its service', () => {
    const r = orderSchema.safeParse({ ...base, items: [{ serviceId: 's1', garmentType: 'رسوم استعجال', fabric: '', quantity: 1, price: 50 }] });
    expect(r.success).toBe(true);
    expect((r as any).data.items[0].serviceId).toBe('s1');
  });
  it('a garment still needs its fabric', () => {
    const r = orderSchema.safeParse({ ...base, items: [{ garmentType: 'عباية', fabric: '', quantity: 1, price: 400 }] });
    expect(r.success).toBe(false);
    expect((r as any).error.issues[0].path).toEqual(['items', 0, 'fabric']);
  });
  it('goes to the server as its service, its quantity and price only', () => {
    expect(lineToServerItem({ serviceId: 's1', garmentType: 'رسوم استعجال', quantity: 2, price: 50, fabricId: 'x', consumedMeters: 3 }))
      .toEqual({ service_id: 's1', quantity: 2, price: 50 });
  });
});
