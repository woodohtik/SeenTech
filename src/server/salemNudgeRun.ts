// One check of Salem's own messages for one employee (seen-salem-employee-task.md, phase 4): what is new, written
// once in salem_nudges, and only the new rows returned. Two tabs asking at once get it once between them: the
// table's (employee, key) is unique and the insert skips what is already there.
//
//   off            the platform's switch (assistant on, its nudges on), the shop's switch, the owner's consent,
//                  the employee's «يراسلني من نفسه» -- the same gates as the chat, but no turn is counted and
//                  no AI is asked: the texts are ready ones (salemNudges.ts), so they cost nothing.
//   reminders      every check, when their time has come.
//   the welcome    the first check of the day (Riyadh's day).
//   the rounds     two hours or more after the last of the day's messages, at most 4 a day, 2 messages each.
import { addDays, shopToday } from './assistantContext.ts';
import { assistantBranchScope } from './assistantBranch.ts';
import { hasOperationalPermission, type AssistantToolContext } from './assistantToolGuard.ts';
import { loadAssistantSettings } from './assistantTurn.ts';
import { readOptIn } from './assistantOptIn.ts';
import { composeRound, composeWelcome, reminderNudge, type LowStock, type Nudge, type NudgeAccess, type ShopFacts } from './salemNudges.ts';

type Db = any;
export interface NudgeWho { tenantId: string; uid: string; role?: string; staffId?: string | null }
export interface SentNudge { id: string; kind: string; body: string; at: string }

export const ROUNDS_A_DAY = 4;
export const ROUND_GAP_MS = 2 * 3_600_000;
const riyadhHour = (now: Date) => (now.getUTCHours() + 3) % 24;
const dayStart = (day: string) => `${day}T00:00:00+03:00`;

async function access(ctx: AssistantToolContext): Promise<NudgeAccess> {
  const owner = ctx.userRole === 'owner' || ctx.userRole === 'super_admin';
  const [orders, financial, shifts, inventory] = await Promise.all(
    ['orders.view', 'reports.financial', 'shifts.manage', 'inventory.view'].map((k) => hasOperationalPermission(ctx, k)),
  );
  return { owner, orders, financial, shifts, inventory };
}

/** Is it on for this employee? The same gates as the chat, without counting a turn. */
export async function nudgesOn(db: Db, who: NudgeWho): Promise<{ vertical: string } | null> {
  if (!who.staffId) return null;
  const settings = await loadAssistantSettings(db);
  if (!settings?.is_enabled || settings.nudges_enabled === false) return null;
  const [{ data: tenant }, { data: prefs }, optedIn] = await Promise.all([
    db.from('tenants').select('assistant_enabled, vertical').eq('id', who.tenantId).maybeSingle(),
    db.from('salem_nudge_prefs').select('enabled').eq('tenant_id', who.tenantId).eq('staff_id', who.staffId).maybeSingle(),
    readOptIn(db, who.tenantId, settings.active_provider),
  ]);
  if (!tenant || tenant.assistant_enabled === false || !optedIn || prefs?.enabled === false) return null;
  return { vertical: tenant.vertical || 'mens_tailoring' };
}

/** The reminders whose time has come; each taken by one check only. */
async function dueReminders(db: Db, owner: Record<string, string>, now: Date, day: string): Promise<Nudge[]> {
  const { data, error } = await db.from('salem_reminders')
    .update({ delivered_at: now.toISOString() })
    .match(owner).is('delivered_at', null).is('cancelled_at', null).lte('due_at', now.toISOString())
    .select('id, body');
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: any) => reminderNudge(r.id, r.body, day));
}

export async function runNudges(db: Db, who: NudgeWho, now: Date = new Date()): Promise<SentNudge[]> {
  const on = await nudgesOn(db, who);
  if (!on || !who.staffId) return [];
  const owner = { tenant_id: who.tenantId, staff_id: who.staffId };
  const day = shopToday(now);
  const ctx: AssistantToolContext = { tenantId: who.tenantId, userId: who.uid, userRole: who.role ?? '', staffId: who.staffId };

  const [{ data: today, error: todayErr }, { data: prefs }, reminders] = await Promise.all([
    db.from('salem_nudges').select('dedup_key, kind, created_at').match(owner).gte('created_at', dayStart(day)),
    db.from('salem_nudge_prefs').select('round_day, rounds').match(owner).maybeSingle(),
    dueReminders(db, owner, now, day),
  ]);
  if (todayErr) throw new Error(todayErr.message);
  const sent = new Set<string>((today ?? []).map((r: any) => r.dedup_key));
  const welcomed = sent.has(`welcome:${day}:hello`);
  const last = Math.max(0, ...(today ?? []).filter((r: any) => r.kind !== 'reminder').map((r: any) => Date.parse(r.created_at)));
  const rounds = prefs?.round_day === day ? Number(prefs.rounds) || 0 : 0;
  const roundDue = welcomed && rounds < ROUNDS_A_DAY && now.getTime() - last >= ROUND_GAP_MS;

  let out: Nudge[] = [...reminders];
  if (!welcomed || roundDue) {
    const can = await access(ctx);
    const branch = await assistantBranchScope(who.staffId);
    const [{ data: facts, error: factsErr }, low] = await Promise.all([
      db.rpc('salem_shop_facts', { p_tenant_id: who.tenantId, p_branch_id: branch }),
      can.inventory ? db.rpc('assistant_get_low_stock_alerts', { p_tenant_id: who.tenantId, p_limit: 5 }) : Promise.resolve({ data: [] }),
    ]);
    if (factsErr) throw new Error(factsErr.message);
    const lowStock: LowStock[] = Array.isArray(low?.data) ? low.data : [];
    if (!welcomed) {
      const [{ data: staff }, sales] = await Promise.all([
        db.from('staff').select('name').eq('id', who.staffId).maybeSingle(),
        can.financial
          ? db.rpc('assistant_get_sales_summary', { p_tenant_id: who.tenantId, p_start: addDays(day, -1), p_end: addDays(day, -1), p_branch_id: branch })
          : Promise.resolve({ data: null }),
      ]);
      const s = sales?.data;
      out.push(...composeWelcome({
        facts: facts as ShopFacts, access: can, lowStock, vertical: on.vertical,
        firstName: String(staff?.name ?? '').trim().split(/\s+/)[0] ?? '', hour: riyadhHour(now),
        sales: s ? { total: Number(s.totalSales) || 0, invoices: Number(s.invoiceCount) || 0 } : null,
      }));
    } else {
      const round = composeRound({ facts: facts as ShopFacts, access: can, lowStock, vertical: on.vertical, sent });
      if (round.length) {
        out.push(...round);
        const { error } = await db.from('salem_nudge_prefs').upsert({ ...owner, round_day: day, rounds: rounds + 1 }, { onConflict: 'tenant_id,staff_id' });
        if (error) throw new Error(error.message);
      }
    }
  }
  out = out.filter((n) => !sent.has(n.key));
  if (!out.length) return [];

  const { data: rows, error } = await db.from('salem_nudges')
    .upsert(out.map((n) => ({ ...owner, kind: n.kind, dedup_key: n.key, body: n.body })), { onConflict: 'tenant_id,staff_id,dedup_key', ignoreDuplicates: true })
    .select('id, kind, dedup_key, body, created_at');
  if (error) throw new Error(error.message);
  const order = new Map(out.map((n, i) => [n.key, i]));
  return (rows ?? [])
    .sort((a: any, b: any) => (order.get(a.dedup_key) ?? 0) - (order.get(b.dedup_key) ?? 0))
    .map((r: any) => ({ id: r.id, kind: r.kind, body: r.body, at: r.created_at }));
}
