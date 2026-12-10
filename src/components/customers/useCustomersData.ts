import { useEffect, useState } from 'react';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import { handleFirestoreError, OperationType } from '../../lib/appErrors';
import { getCachedCustomers } from '../../lib/offline/cacheSync';
import { isNetworkFailure } from '../../lib/offline/outbox';
import { customerFromRow } from './customerFormData';

/*
 * seen-split-large-files-task.md, wave D: what the customers screen loads --
 * the customers (react-query, the device's copy first), their balances,
 * order counts and purchases, and the realtime channels -- moved out of
 * Customers.tsx as it was, with the same queries and the same timing.
 * Pinned by useCustomersData.test.tsx.
 */

export function useCustomersData({
  tenantId,
  queryClient,
  toastWarning,
  t,
}: {
  tenantId: string;
  queryClient: QueryClient;
  toastWarning: (...args: any[]) => void;
  t: any;
}) {
  const [customerBalances, setCustomerBalances] = useState<Record<string, number>>({});
  const [customerOrderCounts, setCustomerOrderCounts] = useState<Record<string, number>>({});
  const [customerTotalPurchases, setCustomerTotalPurchases] = useState<Record<string, number>>({});

  // Phase 3 of seen-offline-coverage-and-performance-task.md: the customer
  // list itself is owned by react-query now (instant display on revisit +
  // it keeps the last successful list showing through a failed refetch on
  // its own). getCachedCustomers is Dexie/IndexedDB, which is async and so
  // can't seed a synchronous `initialData` the way Suppliers.tsx's
  // localStorage-backed lastKnownCache does -- the effect below seeds it
  // via setQueryData as soon as that resolves instead, before the network
  // fetch (usually) has a chance to.
  const customersQuery = useQuery({
    queryKey: ['customers', tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false });
      if (error) throw error;

      return (data || []).map(customerFromRow);
    },
    enabled: !!tenantId,
    staleTime: 30_000,
  });
  const customers = customersQuery.data ?? [];
  const isLoading = customersQuery.isLoading;

  useEffect(() => {
    if (!tenantId || queryClient.getQueryData(['customers', tenantId])) return;
    getCachedCustomers(tenantId).then(cached => {
      if (cached.length && !queryClient.getQueryData(['customers', tenantId])) {
        queryClient.setQueryData(['customers', tenantId], cached);
      }
    }).catch(() => {});
  }, [tenantId, queryClient]);

  useEffect(() => {
    if (!customersQuery.error) return;
    if (isNetworkFailure(customersQuery.error)) {
      if (customers.length) {
        toastWarning(t('offline.showing_cached_customers', 'يتم عرض العملاء المخزَّنين من آخر اتصال، قد لا يكونون محدَّثين.'));
      }
    } else {
      handleFirestoreError(customersQuery.error, OperationType.LIST, 'customers');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customersQuery.error]);

  // Balances/counts/purchases are a derived side-fetch, not part of the
  // customers query itself -- reruns every time a fresh customer list
  // actually lands (dataUpdatedAt), same as it did inside the old
  // fetchCustomers on every one of its own successful calls.
  useEffect(() => {
    if (!tenantId || !customersQuery.isSuccess) return;
    (async () => {
      try {
        const { data: ordersData, error: ordersError } = await supabase
          .from('orders')
          .select('customer_id, remaining_amount, total_amount')
          .eq('tenant_id', tenantId)
          .neq('status', 'cancelled');

        if (!ordersError && ordersData) {
          const balances: Record<string, number> = {};
          const counts: Record<string, number> = {};
          const purchases: Record<string, number> = {};

          ordersData.forEach(o => {
            if (o.customer_id) {
              balances[o.customer_id] = (balances[o.customer_id] || 0) + (Number(o.remaining_amount) || 0);
              counts[o.customer_id] = (counts[o.customer_id] || 0) + 1;
              purchases[o.customer_id] = (purchases[o.customer_id] || 0) + (Number(o.total_amount) || 0);
            }
          });
          setCustomerBalances(balances);
          setCustomerOrderCounts(counts);
          setCustomerTotalPurchases(purchases);
        }
      } catch (err) {
        console.error('Error fetching customer balances and order counts:', err);
      }
    })();
  }, [tenantId, customersQuery.isSuccess, customersQuery.dataUpdatedAt]);

  useEffect(() => {
    if (!tenantId) return;

    // Customers themselves are owned by the useQuery above -- these
    // channels just invalidate its cache instead of re-fetching by hand.
    const channel = supabase
      .channel('customers-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers', filter: `tenant_id=eq.${tenantId}` }, () => {
        queryClient.invalidateQueries({ queryKey: ['customers', tenantId] });
      })
      .subscribe();

    // Subscribe to order changes to keep balances in sync in real time --
    // the balances effect above reruns whenever the customers query
    // refetches, so this also invalidates that same query rather than
    // fetching orders directly itself.
    const ordersChannel = supabase
      .channel('customers-orders-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `tenant_id=eq.${tenantId}` }, () => {
        queryClient.invalidateQueries({ queryKey: ['customers', tenantId] });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(ordersChannel);
    };
  }, [tenantId, queryClient]);

  return { customersQuery, customers, isLoading, customerBalances, customerOrderCounts, customerTotalPurchases };
}
