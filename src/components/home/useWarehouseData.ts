import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import { fabricNeed, stockTakeDifferences } from '../../utils/warehouseReadings';

/**
 * The warehouse keeper's «الرئيسية» data (seen-reports-by-role-study.md,
 * section 3.7, phase 3), read under the caller's policies. Stock is what
 * branch_inventory holds, as get_low_stock_items sums it.
 */

export interface WarehouseData {
  low: Array<{ id: string; name: string; unit: string | null; min: number; qty: number }>;
  fabric: ReturnType<typeof fabricNeed>;
  awaiting: Array<{ id: string; number: string; supplier: string; expected: string | null }>;
  stockTake: { at: string; reference: string; diff: ReturnType<typeof stockTakeDifferences> } | null;
  transfers: Array<{ id: string; status: string; from: string; to: string }>;
  remnants: Array<{ id: string; name: string; qty: number }>;
}

const num = (v: unknown) => Number(v) || 0;

async function rows<T>(q: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

async function stockOf(ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!ids.length) return out;
  for (let i = 0; i < ids.length; i += 200) {
    const part = await rows<any>(supabase.from('branch_inventory').select('item_id, quantity').in('item_id', ids.slice(i, i + 200)).is('variant_id', null));
    for (const r of part) out.set(r.item_id, (out.get(r.item_id) || 0) + num(r.quantity));
  }
  return out;
}

export async function loadWarehouseData(tenantId: string): Promise<WarehouseData> {
  const [lowRes, shortages, pos, lastTake, transfers, remnantItems, branches] = await Promise.all([
    supabase.rpc('get_low_stock_items' as any, { p_tenant_id: tenantId, p_limit: 500 }),
    rows<any>(supabase.from('fabric_shortages').select('fabric_id, order_id, needed, deducted').eq('tenant_id', tenantId).is('resolved_at', null)),
    rows<any>(supabase.from('purchase_orders').select('id, po_number, expected_date, suppliers(name)').eq('tenant_id', tenantId).in('status', ['confirmed', 'sent']).order('expected_date', { ascending: true, nullsFirst: false }).limit(20)),
    rows<any>(supabase.from('inventory_adjustments').select('id, reference_number, created_at').eq('tenant_id', tenantId).eq('status', 'Approved').eq('adjustment_type', 'Physical Count').order('created_at', { ascending: false }).limit(1)),
    rows<any>(supabase.from('stock_transfers').select('id, status, from_branch_id, to_branch_id').eq('tenant_id', tenantId).in('status', ['pending', 'in_transit']).order('created_at', { ascending: true }).limit(20)),
    rows<any>(supabase.from('inventory_items').select('id, name').eq('tenant_id', tenantId).not('remnant_of', 'is', null)),
    rows<any>(supabase.from('branches').select('id, name').eq('tenant_id', tenantId)),
  ]);
  if (lowRes.error) throw lowRes.error;

  const fabricIds = [...new Set(shortages.map((s: any) => s.fabric_id).filter(Boolean))] as string[];
  const [fabricItems, stock, takeLines] = await Promise.all([
    fabricIds.length ? rows<any>(supabase.from('inventory_items').select('id, name').in('id', fabricIds)) : Promise.resolve([]),
    stockOf([...fabricIds, ...remnantItems.map((r: any) => r.id)]),
    lastTake[0] ? rows<any>(supabase.from('adjustment_items').select('product_name, variance_qty, total_variance_cost').eq('adjustment_id', lastTake[0].id)) : Promise.resolve([]),
  ]);

  const items = new Map<string, { name: string; quantity: number }>(fabricItems.map((i: any) => [i.id, { name: i.name, quantity: stock.get(i.id) || 0 }]));
  const branchName = new Map<string, string>(branches.map((b: any) => [b.id, b.name]));

  return {
    low: ((lowRes.data as any[]) || []).map((r) => ({ id: r.id, name: r.name, unit: r.unit ?? null, min: num(r.min_threshold), qty: num(r.quantity) })),
    fabric: fabricNeed(shortages, items),
    awaiting: pos.map((p: any) => ({ id: p.id, number: p.po_number ?? '', supplier: p.suppliers?.name ?? '', expected: p.expected_date ?? null })),
    stockTake: lastTake[0] ? { at: lastTake[0].created_at, reference: lastTake[0].reference_number ?? '', diff: stockTakeDifferences(takeLines) } : null,
    transfers: transfers.map((t: any) => ({ id: t.id, status: t.status, from: branchName.get(t.from_branch_id) ?? '', to: branchName.get(t.to_branch_id) ?? '' })),
    remnants: remnantItems.map((r: any) => ({ id: r.id, name: r.name, qty: stock.get(r.id) || 0 })).filter((r) => r.qty > 0).sort((a, b) => b.qty - a.qty),
  };
}

export function useWarehouseData(tenantId: string) {
  return useQuery({ queryKey: ['home_warehouse', tenantId], enabled: !!tenantId, staleTime: 60_000, queryFn: () => loadWarehouseData(tenantId) });
}
