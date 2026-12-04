// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { clearPosResume, readPosResume, savePosResume } from './posResume';

afterEach(() => sessionStorage.clear());

// seen-order-page-no-scroll-task.md: «إنشاء طلب جديد» is a page now, so the
// till is left while the order is made -- the cart in progress comes back.
describe('posResume', () => {
  const state = { tenantId: 't1', cart: [{ id: 'a', quantity: 2 }], customer: { id: 'c1', name: 'x' }, discountType: 'fixed' as const, discountValue: 5 };

  it('gives back what the till left, for the same shop', () => {
    savePosResume(state);
    expect(readPosResume('t1')).toEqual(state);
  });
  it('not for another shop', () => {
    savePosResume(state);
    expect(readPosResume('t2')).toBeNull();
  });
  it('once cleared, nothing', () => {
    savePosResume(state);
    clearPosResume();
    expect(readPosResume('t1')).toBeNull();
  });
  it('an empty cart and no customer is not saved', () => {
    savePosResume({ ...state, cart: [], customer: null, discountValue: 0 });
    expect(readPosResume('t1')).toBeNull();
  });
  it('unreadable storage: nothing, no error', () => {
    sessionStorage.setItem('seen.pos.resume', '{not json');
    expect(readPosResume('t1')).toBeNull();
  });
});
