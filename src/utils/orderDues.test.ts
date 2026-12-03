import { describe, expect, it, test } from 'vitest';
import { orderBadgeDue, customerTotalDue } from './orderDues';

// seen-merchant-trial-test-2026-11-26.md, phase 3 item 9: the red badge on an
// order of 115 said 920 -- the customer's whole debt, not this order's.
const unpaid = [{ id: 'a', remainingAmount: 65 }, { id: 'b', remainingAmount: 855 }];

test("the badge is this order's own remainder", () => {
  expect(orderBadgeDue({ id: 'a', remainingAmount: 65 })).toBe(65);
  expect(orderBadgeDue({ id: 'c', remainingAmount: 0 })).toBe(0);
  expect(orderBadgeDue({ id: 'd', remainingAmount: null })).toBe(0);
});

test("the customer's whole debt stays available, for the dues window", () => {
  expect(customerTotalDue(unpaid)).toBe(920);
});

// seen-live-audit-round5-2026-12-03-task.md, M1: a cancelled order whose
// deposit went back still showed «200 متبقي» on its card and in its panel.
describe('a cancelled order owes nothing', () => {
  it('its badge is 0 and it adds nothing to the customer\'s debt', () => {
    expect(orderBadgeDue({ remainingAmount: 200, status: 'cancelled' })).toBe(0);
    expect(customerTotalDue([{ remainingAmount: 200, status: 'cancelled' }, { remainingAmount: 150, status: 'cutting' }])).toBe(150);
  });
});
