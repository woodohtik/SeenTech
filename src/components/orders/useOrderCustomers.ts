import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { getCachedCustomers } from '../../lib/offline/cacheSync';
import type { Customer, Order } from '../../types';

/**
 * The customers of the orders «الطلبات» shows (seen-order-speed-number-fields-task.md, phase 4).
 * The page read every customer of the shop, every column, on each open; it uses a customer's
 * phone (WhatsApp), name (what is owed) and measurements (older orders kept no copy). It now
 * reads those columns for the customers of its orders only, each customer once, in parts
 * (a URL has a limit). Without a connection it uses the customers on the device.
 */
export const ORDER_CUSTOMER_COLUMNS = 'id, tenant_id, name, phone, measurements, company_name, is_test, created_at';
const PART = 150;

function mapped(c: Record<string, any>): Customer {
  return { ...c, isTest: c.is_test, isB2B: !!c.company_name, createdAt: c.created_at, tenantId: c.tenant_id } as unknown as Customer;
}

export function useOrderCustomers(tenantId: string | null | undefined, orders: Order[]): Customer[] {
  const known = useRef(new Map<string, Customer>());
  const asked = useRef(new Set<string>());
  const [version, setVersion] = useState(0);
  const ids = useMemo(() => [...new Set(orders.map((o) => o.customerId).filter((id): id is string => !!id))], [orders]);
  const key = ids.join(',');

  useEffect(() => { known.current = new Map(); asked.current = new Set(); setVersion((v) => v + 1); }, [tenantId]);

  useEffect(() => {
    if (!tenantId) return;
    const missing = ids.filter((id) => !asked.current.has(id));
    if (missing.length === 0) return;
    missing.forEach((id) => asked.current.add(id));
    const into = known.current; // a read for the shop before this one does not land in this one's
    void (async () => {
      let failed = false;
      for (let i = 0; i < missing.length; i += PART) {
        const part = missing.slice(i, i + PART);
        const { data, error } = await supabase.from('customers').select(ORDER_CUSTOMER_COLUMNS).eq('tenant_id', tenantId).in('id', part);
        if (error) { failed = true; part.forEach((id) => asked.current.delete(id)); continue; }
        for (const row of (data || []) as Record<string, any>[]) into.set(row.id, mapped(row));
      }
      if (failed) {
        const want = new Set(missing);
        for (const c of await getCachedCustomers(tenantId).catch(() => [])) {
          if (want.has(c.id) && !into.has(c.id)) into.set(c.id, c as unknown as Customer);
        }
      }
      // Also when the list changed meanwhile: these customers are not asked for again.
      setVersion((v) => v + 1);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, key]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => ids.map((id) => known.current.get(id)).filter((c): c is Customer => !!c), [key, version]);
}
