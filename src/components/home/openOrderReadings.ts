/**
 * seen-reports-by-role-study.md, phase 5a (ف11): the open orders' readings
 * come from the database (public.report_open_order_readings: one
 * definition, its cases in src/shared/readingsCases.json). The page reads
 * the counts and sums as given, and loads only the orders on its lists --
 * not every open order, as it did.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import type { WorkflowStage } from '../../types/expansion';
import type { HomeOrder } from '../../utils/homeReadings';

type Ids = { ids: string[] };
export interface RawOpenReadings {
  today: string;
  due_today: Ids & { ready: number };
  ready_due_today: Ids & { remaining: number };
  late: Ids & { by_tailor: Array<{ tailor_id: string | null; count: number }> };
  ready_not_collected: Ids & { remaining: number; days: number };
  collect_on_delivery: Ids & { remaining: number };
  workshop_load: Array<{ tailor_id: string | null; stage_key: string; count: number }>;
}

export interface OpenReadings {
  due: { orders: HomeOrder[]; ready: number };
  readyToday: { orders: HomeOrder[]; remaining: number };
  late: Array<{ tailorId: string | null; count: number }>;
  waiting: { orders: HomeOrder[]; remaining: number; days: number };
  collect: { orders: HomeOrder[]; remaining: number };
  load: { stageKeys: string[]; rows: Array<{ tailorId: string | null; counts: Record<string, number>; total: number }> };
}

/** Every order on one of the lists, once. */
export function readingIds(raw: RawOpenReadings): string[] {
  return [...new Set([raw.due_today, raw.ready_due_today, raw.late, raw.ready_not_collected, raw.collect_on_delivery].flatMap((r) => r.ids))];
}

/** The database's readings on the page's cards: its counts and sums, the orders in its order. */
export function fromReadings(raw: RawOpenReadings, byId: ReadonlyMap<string, HomeOrder>, stages: ReadonlyArray<WorkflowStage>): OpenReadings {
  const list = (ids: string[]) => ids.map((id) => byId.get(id)).filter((o): o is HomeOrder => !!o);
  const rows = new Map<string | null, { tailorId: string | null; counts: Record<string, number>; total: number }>();
  for (const w of raw.workshop_load) {
    const row = rows.get(w.tailor_id) ?? { tailorId: w.tailor_id, counts: {}, total: 0 };
    row.counts[w.stage_key] = Number(w.count);
    row.total += Number(w.count);
    rows.set(w.tailor_id, row);
  }
  return {
    due: { orders: list(raw.due_today.ids), ready: Number(raw.due_today.ready) },
    readyToday: { orders: list(raw.ready_due_today.ids), remaining: Number(raw.ready_due_today.remaining) },
    late: raw.late.by_tailor.map((l) => ({ tailorId: l.tailor_id, count: Number(l.count) })),
    waiting: { orders: list(raw.ready_not_collected.ids), remaining: Number(raw.ready_not_collected.remaining), days: Number(raw.ready_not_collected.days) },
    collect: { orders: list(raw.collect_on_delivery.ids), remaining: Number(raw.collect_on_delivery.remaining) },
    load: {
      stageKeys: [...stages].filter((s) => s.phase === 'received' || s.phase === 'in_progress').sort((a, b) => a.sort - b.sort).map((s) => s.stage_key),
      rows: [...rows.values()],
    },
  };
}

export interface OpenReadingsData { raw: RawOpenReadings; orders: Map<string, HomeOrder>; tailorNames: Map<string, string> }

const ORDER_COLUMNS = 'id, order_number, customer_name, delivery_date, status, status_key, remaining_amount, total_amount, assigned_tailor_id, tracking_token, customers(phone)';

export async function loadOpenOrderReadings(tenantId: string): Promise<OpenReadingsData> {
  const { data, error } = await supabase.rpc('report_open_order_readings' as never);
  if (error) throw error;
  const raw = data as unknown as RawOpenReadings;
  const ids = readingIds(raw);
  const orders = new Map<string, HomeOrder>();
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 200) chunks.push(ids.slice(i, i + 200));
  const [staff, ...pages] = await Promise.all([
    supabase.from('staff').select('id, name').eq('tenant_id', tenantId),
    ...chunks.map((c) => supabase.from('orders').select(ORDER_COLUMNS).in('id', c)),
  ]);
  for (const page of pages) {
    if (page.error) throw page.error;
    for (const r of (page.data || []) as any[]) {
      orders.set(r.id, {
        id: r.id, status: r.status, status_key: r.status_key, deliveryDate: r.delivery_date,
        remainingAmount: Number(r.remaining_amount) || 0, totalAmount: Number(r.total_amount) || 0,
        assignedTailorId: r.assigned_tailor_id, orderNumber: r.order_number, customerName: r.customer_name,
        customerPhone: r.customers?.phone ?? null, trackingToken: r.tracking_token,
      });
    }
  }
  const tailorNames = new Map<string, string>(((staff.data || []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name]));
  return { raw, orders, tailorNames };
}

export function useOpenOrderReadings(tenantId: string) {
  return useQuery({ queryKey: ['home_open_readings', tenantId], enabled: !!tenantId, staleTime: 30_000, queryFn: () => loadOpenOrderReadings(tenantId) });
}
