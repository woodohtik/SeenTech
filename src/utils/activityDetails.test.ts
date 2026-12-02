import { describe, expect, it } from 'vitest';
import { idsInDetails, withOrderNumbers } from './activityDetails';

const ID = '0b5ec3d1-56e0-4d02-a361-5c7e3e8b2fb0';
// seen-live-audit-round2-2026-12-02-task.md, T3.
describe("the activity log's details", () => {
  it("an order's internal id becomes its number", () => {
    expect(withOrderNumbers(`مرتجع بقيمة 60.00 على الطلب ${ID}`, new Map([[ID, 23]]))).toBe('مرتجع بقيمة 60.00 على الطلب #23');
  });
  it('an unknown id stays, and the ids are found once each', () => {
    expect(withOrderNumbers(`x ${ID}`, new Map())).toBe(`x ${ID}`);
    expect(idsInDetails([`a ${ID}`, `b ${ID.toUpperCase()}`, 'c'])).toEqual([ID]);
  });
});
