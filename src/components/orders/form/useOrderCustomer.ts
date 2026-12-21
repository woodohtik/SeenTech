import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabase/client';
import { getCachedCustomers } from '../../../lib/offline/cacheSync';

/**
 * The order's customer (seen-order-speed-number-fields-task.md, phase 1): the page reads no list
 * of all the shop's customers any more. The customer chosen in the field brings their row from the
 * list (the card shows at once); their measurements are then read alone, behind it. A customer
 * named by the address (the customers page, «كرر الطلب», the till) is read alone. With no
 * connection, from the device.
 *
 * `measurements` is undefined until read (null: read, none saved).
 */
export interface OrderCustomerRow {
  id: string;
  name: string;
  phone?: string | null;
  company_name?: string | null;
  measurements?: Record<string, any> | null;
}

const COLUMNS = 'id, name, phone, measurements, company_name';

async function readCustomer(tenantId: string, id: string): Promise<OrderCustomerRow | null> {
  try {
    const { data } = await supabase.from('customers').select(COLUMNS).eq('tenant_id', tenantId).eq('id', id).maybeSingle();
    if (data) return data as unknown as OrderCustomerRow;
  } catch { /* the device's, below */ }
  try {
    const c: any = (await getCachedCustomers(tenantId)).find((x) => x.id === id);
    return c ? { id: c.id, name: c.name, phone: c.phone, company_name: c.companyName ?? c.company_name ?? null, measurements: c.measurements ?? null } : null;
  } catch { return null; }
}

export function useOrderCustomer(tenantId: string, customerId: string) {
  const [rows, setRows] = useState<Record<string, OrderCustomerRow>>({});
  const [looking, setLooking] = useState(false);
  const reading = useRef(new Map<string, Promise<OrderCustomerRow | null>>());
  const customer = customerId ? rows[customerId] : undefined;
  const measured = !!customer && customer.measurements !== undefined;

  const keep = (full: OrderCustomerRow) => setRows((prev) => ({ ...prev, [full.id]: { ...prev[full.id], ...full, measurements: full.measurements ?? null } }));
  /** One read per customer at a time; a failure is not kept. */
  const read = (id: string) => {
    let p = reading.current.get(id);
    if (!p) {
      p = readCustomer(tenantId, id).then((full) => { reading.current.delete(id); if (full) keep(full); return full; });
      reading.current.set(id, p);
    }
    return p;
  };

  useEffect(() => {
    if (!tenantId || !customerId || measured) return;
    let cancelled = false;
    if (!customer) setLooking(true);
    void read(customerId).then(() => { if (!cancelled) setLooking(false); });
    return () => { cancelled = true; setLooking(false); };
    // `customer` follows customerId and measured.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, customerId, measured]);

  return {
    customer,
    /** The measurements are read: a piece's page may open, the preferences fill the lines. */
    measured,
    /** Named but not read yet. */
    looking: looking && !customer,
    /** The row the field chose (from the list, or a customer just added). */
    remember: (row: { id: string; name: string; phone?: string | null; companyName?: string | null; company_name?: string | null; measurements?: Record<string, any> | null }) => {
      setRows((prev) => (prev[row.id] ? prev : {
        ...prev,
        [row.id]: { id: row.id, name: row.name, phone: row.phone ?? null, company_name: row.company_name ?? row.companyName ?? null, ...('measurements' in row ? { measurements: row.measurements ?? null } : {}) },
      }));
    },
    /** For saving: the customer with their measurements (read now if they are not yet). */
    measuredCustomer: async (): Promise<OrderCustomerRow | undefined> => {
      if (!customerId) return undefined;
      if (measured) return customer;
      return (await read(customerId)) ?? undefined;
    },
    /** Measurements saved on a piece's page. */
    setMeasurements: (id: string, measurements: Record<string, any>) => setRows((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], measurements } } : prev)),
  };
}
