import { describe, expect, it, vi } from 'vitest';
import type { MoyasarApi, MoyasarInvoice } from './moyasar';
import type { BillingDeps } from './payments';
import { createLink } from './payments';
import { renewalStage, runRenewals } from './renewals';
import { memoryStore } from './memoryStore.testkit';

// seen-moyasar-payments-task.md, phase 6.
const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY - 60_000).toISOString();

function setup() {
  const db = memoryStore();
  const invoices = new Map<string, MoyasarInvoice>();
  const api: MoyasarApi = {
    createInvoice: vi.fn(async (i) => { const inv = { id: `inv-${invoices.size + 1}`, status: 'initiated', url: 'https://pay.example/x', payments: [], ...i }; invoices.set(inv.id, inv); return inv; }),
    fetchInvoice: async (id) => invoices.get(id)!,
    cancelInvoice: async (id) => { invoices.get(id)!.status = 'canceled'; },
    verifyWebhook: async () => undefined,
  };
  const deps: BillingDeps = { store: db.store, api, config: { secretKey: 'k', webhookSecret: 's', mode: 'test', apiUrl: '', origin: 'http://localhost:3000' }, sleep: async () => undefined };
  return { ...db, invoices, api, deps };
}

describe('renewalStage', () => {
  it('30, 7 and 1; a day the timer missed is caught the next', () => {
    const now = new Date();
    const stage = (days: number) => renewalStage(new Date(now.getTime() + days * DAY).toISOString(), now);
    expect([31, 30, 29, 8, 7, 6, 2, 1, 0.5, -1].map(stage)).toEqual([null, 30, 30, 30, 7, 7, 7, 1, 1, null]);
  });
});

describe('runRenewals', () => {
  it('one notice per stage and one link, however many times it runs', async () => {
    const s = setup();
    const t = s.shop({ subscription_end_date: inDays(20) });
    await runRenewals(s.deps);
    await runRenewals(s.deps);
    expect(s.notices).toHaveLength(1);
    s.tenants.get(t.id)!.subscription_end_date = s.notices[0].metadata.ends_at;
    const later = { ...s.deps, now: () => new Date(Date.now() + 14 * DAY) };
    await runRenewals(later);
    expect(s.notices.map((n) => n.metadata.stage)).toEqual([30, 7]);
  });

  it('leaves out a trial, a lifetime shop, a showcase shop, a free plan and one far from its end', async () => {
    const s = setup();
    s.shop({ is_trial: true });
    s.shop({ license_type: 'lifetime' });
    s.shop({ is_showcase: true });
    s.shop({ plan_id: 'free' });
    s.shop({ subscription_end_date: inDays(60) });
    expect((await runRenewals(s.deps)).due).toBe(0);
    expect(s.api.createInvoice).not.toHaveBeenCalled();
  });

  it('a payment whose event never came is found', async () => {
    const s = setup();
    const t = s.shop();
    const link = await createLink(s.deps, { tenantId: t.id, purpose: 'subscription_annual', planCode: 'basic', userId: null, source: 'checkout' });
    const inv = s.invoices.get(s.payments.get(link.id)!.moyasar_invoice_id!)!;
    Object.assign(inv, { status: 'paid', payments: [{ id: 'p1', status: 'paid', amount: 99900, currency: 'SAR' }] });
    expect((await runRenewals(s.deps)).settled).toBe(1);
    expect(s.receipts).toHaveLength(1);
  });

  it('one shop that fails does not stop the others', async () => {
    const s = setup();
    s.shop(); s.shop();
    vi.mocked(s.api.createInvoice).mockRejectedValueOnce(new Error('down'));
    expect(await runRenewals(s.deps)).toMatchObject({ failed: 1, reminded: 1 });
  });
});
