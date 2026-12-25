import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';

/**
 * Whether the shop still has its first order to make (seen-first-order-guide-task.md, question 1): no order at all,
 * and «أول طلب» not claimed (tenant_milestones -- a shop of long standing has it from the celebrations' backfill).
 * Asked once, only when `enabled`. 'unknown' until both answers are in; an error counts as «not pending».
 */
export function useFirstOrderPending(tenantId: string, enabled: boolean): 'unknown' | 'yes' | 'no' {
  const [answer, setAnswer] = useState<'unknown' | 'yes' | 'no'>('unknown');
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void Promise.all([
      supabase.from('orders').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).limit(1),
      supabase.from('tenant_milestones').select('key').eq('tenant_id', tenantId).eq('key', 'first_order').limit(1),
    ]).then(([orders, claimed]) => {
      if (!live) return;
      const none = !orders.error && (orders.count ?? 0) === 0 && !claimed.error && (claimed.data ?? []).length === 0;
      setAnswer(none ? 'yes' : 'no');
    }, () => { if (live) setAnswer('no'); });
    return () => { live = false; };
  }, [tenantId, enabled]);
  return answer;
}
