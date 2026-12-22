import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase/client';
import { useRealtimeSync } from './useRealtimeSync';

// Shops known to have an order: an order is never un-made, so once true it stays (this tab).
const known = new Set<string>();

/** For tests: forget what is kept in memory. */
export function forgetShopOrders(): void {
  known.clear();
}

/**
 * Whether the shop has at least one order (seen-trial-skip-setup-task.md, phase 4): the
 * «أكمل تهيئة حسابك» bar shows only after the first one. One `head` request, kept in memory once
 * true. While false it asks again on each page change and on a new order live, so the bar shows
 * right after the first order is saved, without a reload.
 */
export function useShopHasOrders(tenantId: string | null | undefined): boolean {
  const [has, setHas] = useState(() => !!tenantId && known.has(tenantId));
  const { pathname } = useLocation();

  const check = useCallback(async () => {
    if (!tenantId) return;
    if (known.has(tenantId)) { setHas(true); return; }
    const { count, error } = await supabase.from('orders').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).limit(1);
    if (!error && (count ?? 0) > 0) {
      known.add(tenantId);
      setHas(true);
    }
  }, [tenantId]);

  useEffect(() => {
    setHas(!!tenantId && known.has(tenantId));
  }, [tenantId]);

  useEffect(() => {
    if (!has) void check();
  }, [check, has, pathname]);

  useRealtimeSync('orders', has ? undefined : tenantId ?? undefined, () => { void check(); });
  return has;
}
