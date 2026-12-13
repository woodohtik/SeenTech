import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-assistant-speed-task.md, phase 3 (items 1 and 2):
// - the employee's permissions are read once per question, not once per tool;
// - the audit rows (assistant_tool_calls) are kept during the reply and
//   written in one insert after it (founder question 4), refusals included.

const insert = vi.fn(async (_rows: unknown) => ({ error: null }));
const loadEffectivePermissions = vi.fn(async (_staffId: string) => ({ 'orders.view': true } as Record<string, boolean>));

vi.mock('./supabase-admin.ts', () => ({ supabaseAdmin: { from: vi.fn(() => ({ insert })) } }));
vi.mock('./middleware/requirePermission.ts', () => ({ loadEffectivePermissions }));

const { hasOperationalPermission, logToolCall, flushToolCalls, newToolCallLog } = await import('./assistantToolGuard');

beforeEach(() => { insert.mockClear(); loadEffectivePermissions.mockClear(); });

describe('permissions: once per question', () => {
  it('reads the employee\'s permissions once for several tools', async () => {
    const ctx = { tenantId: 'T', userId: 'U', userRole: 'cashier', staffId: 'S' };
    const answers = await Promise.all([
      hasOperationalPermission(ctx, 'orders.view'),
      hasOperationalPermission(ctx, 'inventory.view'),
    ]);
    expect(await hasOperationalPermission(ctx, 'orders.view')).toBe(true);
    expect(answers).toEqual([true, false]);
    expect(loadEffectivePermissions).toHaveBeenCalledTimes(1);
  });

  it('never reads them for the owner, and refuses without an employee', async () => {
    expect(await hasOperationalPermission({ tenantId: 'T', userId: 'U', userRole: 'owner', staffId: 'S' }, 'x')).toBe(true);
    expect(await hasOperationalPermission({ tenantId: 'T', userId: 'U', userRole: 'cashier' }, 'orders.view')).toBe(false);
    expect(loadEffectivePermissions).not.toHaveBeenCalled();
  });

  it('a failed read refuses, as before', async () => {
    loadEffectivePermissions.mockRejectedValueOnce(new Error('boom'));
    expect(await hasOperationalPermission({ tenantId: 'T', userId: 'U', userRole: 'cashier', staffId: 'S' }, 'orders.view')).toBe(false);
  });
});

describe('the audit rows: written once, after the reply', () => {
  it('keeps the rows during the reply and writes them in one insert', async () => {
    const ctx = { tenantId: 'T', userId: 'U', userRole: 'cashier', staffId: 'S', toolLog: newToolCallLog() };
    await logToolCall(ctx, 'getPendingOrders', {}, false);
    await logToolCall(ctx, 'getLowStockAlerts', {}, true, 'insufficient_permission');
    expect(insert).not.toHaveBeenCalled();

    await flushToolCalls(ctx);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0][0]).toEqual([
      { tenant_id: 'T', user_id: 'U', user_role: 'cashier', tool_name: 'getPendingOrders', params: {}, denied: false, deny_reason: null },
      { tenant_id: 'T', user_id: 'U', user_role: 'cashier', tool_name: 'getLowStockAlerts', params: {}, denied: true, deny_reason: 'insufficient_permission' },
    ]);

    await flushToolCalls(ctx); // nothing left
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it('without a log to keep them in, writes at once (as before)', async () => {
    await logToolCall({ tenantId: 'T', userId: 'U', userRole: 'owner' }, 'guidedTour', { topic: 'x' }, false);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it('a failed write is logged, never thrown', async () => {
    insert.mockRejectedValueOnce(new Error('down'));
    const ctx = { tenantId: 'T', userId: 'U', userRole: 'owner', toolLog: newToolCallLog() };
    await logToolCall(ctx, 'getPendingOrders', {}, false);
    await expect(flushToolCalls(ctx)).resolves.toBeUndefined();
  });
});
