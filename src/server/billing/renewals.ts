import { createLink, isAnnualPlan, settle, type BillingDeps } from './payments.ts';
import type { BillingTenant } from './store.ts';

const DAY = 86_400_000;
/** The days before the end that are said: 30, 7 and 1. */
export const RENEWAL_STAGES = [1, 7, 30] as const;

/** The stage a shop is in: a day the timer missed is caught the next, not lost. */
export function renewalStage(endsAt: string, now: Date): number | null {
  const left = new Date(endsAt).getTime() - now.getTime();
  if (!(left > 0)) return null;
  const days = Math.ceil(left / DAY);
  return RENEWAL_STAGES.find((s) => days <= s) ?? null;
}

/**
 * The day's renewals (phase 6): a link ready and one notice in the app for each stage, and a look at the links
 * whose event never came. One shop that fails does not stop the rest.
 */
export async function runRenewals(deps: BillingDeps, opts: { limit?: number; budgetMs?: number } = {}) {
  const now = (deps.now ?? (() => new Date()))();
  const started = Date.now();
  const inTime = () => Date.now() - started < (opts.budgetMs ?? 25_000);
  const counts = { due: 0, reminded: 0, links: 0, settled: 0, failed: 0 };

  const each = async <T>(items: T[], work: (item: T) => Promise<void>) => {
    const queue = [...items];
    await Promise.all(Array.from({ length: 5 }, async () => {
      for (let item = queue.shift(); item !== undefined && inTime(); item = queue.shift()) {
        try { await work(item); } catch (err) {
          counts.failed++;
          deps.log?.('a renewal failed', { reason: err instanceof Error ? err.message : 'unknown' });
        }
      }
    }));
  };

  const lost = await deps.store.unsettled(deps.config.mode, new Date(now.getTime() - 9 * DAY), new Date(now.getTime() - 10 * 60_000), 50);
  await each(lost, async (row) => {
    if ((await settle(deps, row)).applied?.applied) counts.settled++;
    else await deps.store.updatePayment(row.id, ['pending', 'failed'], {}); // looked at: the next run starts with the others
  });

  const ending = await deps.store.endingBefore(now, new Date(now.getTime() + 30 * DAY), opts.limit ?? 300);
  await each(ending, async (tenant: BillingTenant) => {
    const endsAt = tenant.subscription_end_date!;
    const stage = renewalStage(endsAt, now);
    if (!stage || tenant.is_showcase || tenant.license_type === 'lifetime' || !tenant.plan_id) return;
    if (!isAnnualPlan(await deps.store.plan(tenant.plan_id))) return;
    counts.due++;
    if (await deps.store.reminded(tenant.id, stage, endsAt)) return;
    const days = Math.max(1, Math.ceil((new Date(endsAt).getTime() - now.getTime()) / DAY));
    const link = await createLink(deps, { tenantId: tenant.id, purpose: 'subscription_annual', planCode: tenant.plan_id, userId: null, source: 'renewal' });
    counts.links++;
    await deps.store.remind(tenant.id, {
      title: 'اشتراكك في سين قرب ينتهي',
      message: `باقي ${days} يوم على نهاية اشتراكك. جدّده من صفحة الاشتراك.`,
      metadata: { kind: 'subscription_renewal', params: { days }, stage, ends_at: endsAt, billing_payment_id: link.id },
    });
    counts.reminded++;
  });
  return counts;
}
