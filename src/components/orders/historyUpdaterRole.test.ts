import { describe, expect, it } from 'vitest';
import { historyUpdaterRole } from './historyUpdaterRole';

// seen-live-audit-round4-2026-12-03-task.md, N3: the order's status history
// read «محل الفحص التجريبي (موظف)» for the shop's owner -- every role that was
// not a tailor was called «موظف».
const t = ((k: string) => k) as any;
const tv = ((k: string) => `v:${k}`) as any;

describe('historyUpdaterRole', () => {
  it('names the owner and the other built-in roles by their own name', () => {
    expect(historyUpdaterRole('owner', t, tv)).toBe('permissions.roles.owner.name');
    expect(historyUpdaterRole('manager', t, tv)).toBe('permissions.roles.manager.name');
  });

  it('keeps the shop\'s own word for a tailor', () => {
    expect(historyUpdaterRole('tailor', t, tv)).toBe('v:common.roles.tailor');
  });

  it('falls back to «employee» for a role it does not know', () => {
    expect(historyUpdaterRole(undefined, t, tv)).toBe('orders.employee');
  });
});
