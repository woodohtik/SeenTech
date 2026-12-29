import { describe, expect, it } from 'vitest';
import { nudgeIds, nudgeOwner } from './salemNudges';

// seen-salem-employee-task.md, phase 4: Salem's messages belong to the employee of the session. After a PIN
// switch the session's staffId is the one now at the device (authMiddleware), so they see only their own.
describe('the nudge routes', () => {
  it('the owner of the messages is the session\'s employee', () => {
    const req = { user: { tenantId: 't1', uid: 'device-owner', role: 'cashier', staffId: 'acting-staff', deviceStaffId: 'device-staff' } };
    expect(nudgeOwner(req)).toEqual({ tenantId: 't1', uid: 'device-owner', role: 'cashier', staffId: 'acting-staff' });
  });

  it('seen or clicked: up to 20 message ids, nothing else', () => {
    const id = '0b7a1c2e-1111-4222-8333-944455556666';
    expect(nudgeIds([id])).toEqual([id]);
    expect(nudgeIds([])).toBeNull();
    expect(nudgeIds(['1; drop table'])).toBeNull();
    expect(nudgeIds(Array(21).fill(id))).toBeNull();
    expect(nudgeIds('x')).toBeNull();
  });
});
