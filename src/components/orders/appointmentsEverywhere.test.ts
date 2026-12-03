import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round5-2026-12-03-task.md, M2 and M3 (founder questions 2
// and 3): a men's tailoring order had no appointments and no partial delivery
// notes -- both were shown to two activities only.
describe('every order shows its appointments and its partial deliveries', () => {
  const src = readFileSync('src/components/Orders.tsx', 'utf8');
  it('with no activity condition in front of them', () => {
    const before = (tag: string) => src.slice(Math.max(0, src.indexOf(tag) - 160), src.indexOf(tag));
    expect(before('<OrderAppointments')).not.toMatch(/vertical ===/);
    expect(before('<PartialDeliveries')).not.toMatch(/vertical ===/);
  });
});
