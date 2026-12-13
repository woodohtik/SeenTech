import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';

const DAYS = 30;

/**
 * The quantity of each product sold in the last 30 days, for «الأكثر مبيعاً»
 * (seen-pos-product-grid-task.md, Q2): the shop's sale lines (order_items,
 * read under its own policies, so a branch's staff see their branch), the
 * branch's only when the employee has one, cancelled orders left out. No
 * migration. Empty while it loads or on any error: the grid is then by name.
 */
export function usePosTopSellers(tenantId: string | null | undefined, branchId: string | null | undefined): Record<string, number> {
  const [sold, setSold] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    (async () => {
      try {
        const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
        let query = supabase.from('order_items').select('item_id, quantity, orders!inner(status, branch_id)')
          .eq('tenant_id', tenantId).gte('created_at', since).not('item_id', 'is', null).neq('orders.status', 'cancelled');
        if (branchId) query = query.eq('orders.branch_id', branchId);
        const { data, error } = await query.limit(5000);
        if (error || !data || cancelled) return;
        const next: Record<string, number> = {};
        for (const row of data as Array<{ item_id: string; quantity: number | null }>) {
          next[row.item_id] = (next[row.item_id] || 0) + (Number(row.quantity) || 0);
        }
        setSold(next);
      } catch {
        // By name, then.
      }
    })();
    return () => { cancelled = true; };
  }, [tenantId, branchId]);
  return sold;
}
