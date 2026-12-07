import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';

/**
 * Who sees «شغلي» (seen-quick-start-and-no-scroll-order-task.md, phase 2,
 * question 9): whoever has its permission (orders.my_work) AND has work --
 * a tailor, or someone with «يقص», or with an open order given to them, or
 * with an alteration that came back and is not finished. An owner who does
 * not sew sees it nowhere. The one place this is decided: the tab inside
 * «الطلبات» and the page behind it both ask here.
 *
 * Counts only, read once and kept: nothing of an order is fetched.
 */
export interface HasMyWork {
  has: boolean;
  /** The answer is final: false until the permission and the counts are known. */
  settled: boolean;
}

export async function readHasWork(staffId: string): Promise<boolean> {
  const [me, open, back] = await Promise.all([
    supabase.from('staff').select('can_cut').eq('id', staffId).maybeSingle(),
    supabase.from('orders').select('id', { count: 'exact', head: true }).eq('assigned_tailor_id', staffId).not('status', 'in', '(delivered,cancelled)'),
    supabase.from('order_alterations' as any).select('id', { count: 'exact', head: true }).eq('tailor_id', staffId).is('done_at', null),
  ]);
  if (me.error) throw me.error;
  if (open.error) throw open.error;
  if (back.error) throw back.error;
  return !!(me.data as any)?.can_cut || (open.count ?? 0) > 0 || (back.count ?? 0) > 0;
}

export function useHasMyWork(staffId: string | undefined): HasMyWork {
  const { currentStaff } = useStaff();
  const { hasPermission, loading } = usePermissions(currentStaff ?? null);
  const allowed = !loading && hasPermission('orders.my_work');
  const tailor = currentStaff?.role === 'tailor';
  const q = useQuery({
    queryKey: ['has_my_work', staffId],
    enabled: allowed && !tailor && !!staffId,
    staleTime: 60_000,
    queryFn: () => readHasWork(staffId!),
  });
  if (loading) return { has: false, settled: false };
  if (!allowed) return { has: false, settled: true };
  if (tailor) return { has: true, settled: true };
  if (!staffId) return { has: false, settled: true };
  // A reading that failed hides the tab, and does not send the person away from the page: it says so itself.
  if (q.isError) return { has: false, settled: false };
  return { has: !!q.data, settled: q.isSuccess };
}
