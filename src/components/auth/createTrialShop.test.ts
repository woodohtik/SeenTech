import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTrialShop, TRIAL_VERTICAL_UNSAVED } from './createTrialShop';

// seen-trial-skip-setup-task.md, phase 2: sign-up makes the shop, its branch, its owner and the
// setup request as before (moved out of Login.tsx), then saves the activity with start_trial_shop.
function fakeSupabase(rpcResult: { error: unknown } = { error: null }) {
  const inserts: Record<string, any> = {};
  const rpc = vi.fn(async () => rpcResult);
  const from = (table: string) => ({
    insert: (row: any) => {
      inserts[table] = row;
      const done = { error: null, data: { id: `${table}-id` } };
      return { select: () => ({ single: async () => done }), then: (r: any) => Promise.resolve({ error: null }).then(r) };
    },
  });
  return { client: { from, rpc } as any, inserts, rpc };
}

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
});

const input = { userId: 'u1', fullName: 'سالم المالك', email: 'a@b.test', phone: '+966500000001', vertical: 'womens_tailoring', branchName: 'الفرع الرئيسي', branchArea: 'المنطقة' };

describe('createTrialShop', () => {
  it("makes the shop on the free plan with the owner's name, as before", async () => {
    const { client, inserts } = fakeSupabase();
    const res = await createTrialShop(client, input);
    expect(res.tenantId).toBe('tenants-id');
    expect(inserts.tenants).toMatchObject({ name: 'سالم المالك', plan_id: 'free', owner_uid: 'u1', status: 'active' });
    expect(inserts.staff).toMatchObject({ role: 'owner', must_change_pin: true, branch_id: 'branches-id' });
    expect(inserts.tailor_requests).toMatchObject({ onboarding_step: 1, status: 'approved', tenant_id: 'tenants-id' });
  });

  it("then saves the activity, with its starter kit for any activity but men's tailoring", async () => {
    const { client, rpc } = fakeSupabase();
    const res = await createTrialShop(client, input);
    expect(rpc).toHaveBeenCalledWith('start_trial_shop', { p_vertical: 'womens_tailoring', p_starter: true });
    expect(res.verticalSaved).toBe(true);
    const mens = fakeSupabase();
    await createTrialShop(mens.client, { ...input, vertical: 'mens_tailoring' });
    expect(mens.rpc).toHaveBeenCalledWith('start_trial_shop', { p_vertical: 'mens_tailoring', p_starter: false });
  });

  it('a failed activity does not stop the sign-up: kept for the setup screen', async () => {
    const { client } = fakeSupabase({ error: { message: 'boom' } });
    const res = await createTrialShop(client, input);
    expect(res.tenantId).toBe('tenants-id');
    expect(res.verticalSaved).toBe(false);
    expect(store.get(TRIAL_VERTICAL_UNSAVED)).toBe('womens_tailoring');
  });
});
