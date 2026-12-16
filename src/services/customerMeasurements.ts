import { supabase } from '../lib/supabase/client';
import { offlineDb } from '../lib/offline/db';
import { enqueueCustomerMeasurements, isNetworkFailure, SALE_TIMEOUT_MS } from '../lib/offline/outbox';
import type { Measurements } from '../types';

/**
 * An order saves its customer's measurements (seen-order-measure-inline-task.md, phase 2 ه): allowed to whoever may
 * create an order, it changes the measurements only (seen-permissions-fix-task.md, phase 3). With no connection they
 * wait in the queue, before the order ('queued'); anything the server turns down is thrown, and no order is made.
 */
export async function saveCustomerMeasurements(customerId: string, measurements: Measurements): Promise<'saved' | 'queued'> {
  try {
    const { error, status } = await supabase.rpc('save_customer_measurements', { p_customer_id: customerId, p_measurements: measurements as any })
      .abortSignal(AbortSignal.timeout(SALE_TIMEOUT_MS));
    if (error) throw Object.assign(error, { status });
    return 'saved';
  } catch (err) {
    if (!isNetworkFailure(err)) throw err;
    await enqueueCustomerMeasurements(customerId, measurements);
    // The next order on this device starts from them.
    await offlineDb.cachedCustomers.update(customerId, { measurements } as any).catch(() => 0);
    return 'queued';
  }
}
