import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import { monthRange } from '../../utils/accountantReadings';
import { appointmentDayRange } from '../dashboard/UpcomingAppointments';
import type { MyOrder } from '../../utils/myWorkReadings';

/**
 * «شغلي» data (seen-reports-by-role-study.md, sections 3.5 and 3.6, phase
 * 4), read under the tailor's own policies. "Mine" is the order's tailor
 * (orders.assigned_tailor_id), as on the manager's and the accountant's
 * pages. No price or amount is read except the tailor's own commission.
 */

export interface MyWorkData {
  orders: MyOrder[];
  readyRows: Array<{ order_id: string; at: string }>;
  readyPieces: Map<string, number>;
  alterations: Array<{ id: string; reason: string | null; createdAt: string; doneAt: string | null; orderNumber: string; customerName: string }>;
  commission: { amount: number; pieces: number };
  cutting: null | {
    orders: MyOrder[];
    lines: Array<{ order_id: string; fabric_id: string | null; consumed_meters: number | null }>;
    fabricNames: Map<string, string>;
    shortOrders: Set<string>;
    cutToday: number;
  };
}

const num = (v: unknown) => Number(v) || 0;
async function rows<T>(q: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}
const piecesOf = (items: any[] | null | undefined) => Math.max(1, (items || []).reduce((s, i) => s + num(i.quantity), 0));
const toMyOrder = (r: any): MyOrder => ({
  id: r.id, orderNumber: r.order_number, customerName: r.customer_name, status: r.status, status_key: r.status_key,
  deliveryDate: r.delivery_date, pieces: piecesOf(r.order_items),
});

async function piecesFor(ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 200) {
    const part = await rows<any>(supabase.from('order_items').select('order_id, quantity').in('order_id', ids.slice(i, i + 200)));
    for (const r of part) out.set(r.order_id, (out.get(r.order_id) || 0) + num(r.quantity));
  }
  for (const id of ids) if (!out.get(id)) out.set(id, 1);
  return out;
}

export async function loadMyWork(tenantId: string, staffId: string, canCut: boolean, now = new Date()): Promise<MyWorkData> {
  const month = monthRange(now);
  const since = new Date(Math.min(new Date(month.from).getTime(), new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime())).toISOString();
  const [mine, ready, alts, commissionRows] = await Promise.all([
    rows<any>(supabase.from('orders').select('id, order_number, customer_name, status, status_key, delivery_date, order_items(quantity)')
      .eq('tenant_id', tenantId).eq('assigned_tailor_id', staffId).not('status', 'in', '(delivered,cancelled)')),
    rows<any>(supabase.from('order_history').select('order_id, updated_at, orders!inner(assigned_tailor_id)')
      .eq('tenant_id', tenantId).eq('status', 'ready').eq('orders.assigned_tailor_id', staffId).gte('updated_at', since)),
    rows<any>(supabase.from('order_alterations' as any).select('id, reason, created_at, done_at, orders(order_number, customer_name)')
      .eq('tenant_id', tenantId).eq('tailor_id', staffId).order('created_at', { ascending: false }).limit(20)),
    rows<any>(supabase.from('orders').select('calculated_commission, order_items(quantity)')
      .eq('tenant_id', tenantId).eq('assigned_tailor_id', staffId).gte('commission_at', month.from).lt('commission_at', month.to)),
  ]);
  const readyRows = ready.map((r: any) => ({ order_id: r.order_id, at: r.updated_at }));
  const readyPieces = await piecesFor([...new Set(readyRows.map((r) => r.order_id))]);

  let cutting: MyWorkData['cutting'] = null;
  if (canCut) {
    const day = appointmentDayRange(now);
    const [atCutting, cutHistory] = await Promise.all([
      rows<any>(supabase.from('orders').select('id, order_number, customer_name, status, status_key, delivery_date, order_items(quantity, fabric_id, consumed_meters, stock_conflict)')
        .eq('tenant_id', tenantId).eq('status', 'cutting')),
      // «قطع قصّيتها اليوم»: who cut is not recorded (no stage is assigned to
      // a person), so it is the shop's orders that went from cutting to sewing today.
      rows<any>(supabase.from('order_history').select('order_id').eq('tenant_id', tenantId).eq('status', 'sewing').gte('updated_at', day.from).lt('updated_at', day.to)),
    ]);
    const lines = atCutting.flatMap((o: any) => (o.order_items || []).map((l: any) => ({ order_id: o.id, fabric_id: l.fabric_id ?? null, consumed_meters: l.consumed_meters ?? null })));
    const fabricIds = [...new Set(lines.map((l) => l.fabric_id).filter(Boolean))] as string[];
    const fabrics = fabricIds.length ? await rows<any>(supabase.from('inventory_items').select('id, name').in('id', fabricIds)) : [];
    const cutIds = [...new Set(cutHistory.map((h: any) => h.order_id))] as string[];
    const cutPieces = await piecesFor(cutIds);
    cutting = {
      orders: atCutting.map(toMyOrder),
      lines,
      fabricNames: new Map(fabrics.map((f: any) => [f.id, f.name])),
      // A tailor cannot read fabric_shortages (inventory.view); the line's own stock_conflict says its cloth is short.
      shortOrders: new Set(atCutting.filter((o: any) => (o.order_items || []).some((l: any) => l.stock_conflict)).map((o: any) => o.id)),
      cutToday: [...cutPieces.values()].reduce((s, n) => s + n, 0),
    };
  }

  return {
    orders: mine.map(toMyOrder),
    readyRows,
    readyPieces,
    alterations: alts.map((a: any) => ({ id: a.id, reason: a.reason, createdAt: a.created_at, doneAt: a.done_at, orderNumber: String(a.orders?.order_number ?? ''), customerName: a.orders?.customer_name ?? '' })),
    commission: {
      amount: commissionRows.reduce((s: number, r: any) => s + num(r.calculated_commission), 0),
      pieces: commissionRows.reduce((s: number, r: any) => s + piecesOf(r.order_items), 0),
    },
    cutting,
  };
}

/** Whether this member of staff has «يقص». */
export function useCanCut(staffId: string | undefined) {
  return useQuery({
    queryKey: ['staff_can_cut', staffId], enabled: !!staffId, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('staff').select('can_cut').eq('id', staffId!).maybeSingle();
      if (error) throw error;
      return !!(data as any)?.can_cut;
    },
  });
}

export function useMyWork(tenantId: string, staffId: string | undefined, canCut: boolean | undefined) {
  return useQuery({
    queryKey: ['my_work', tenantId, staffId, !!canCut], enabled: !!tenantId && !!staffId && canCut !== undefined, staleTime: 30_000,
    queryFn: () => loadMyWork(tenantId, staffId!, !!canCut),
  });
}
