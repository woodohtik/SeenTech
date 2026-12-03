import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase/client';
import { offerStatus, rowToOffer, shopToday, type OfferRow } from '../lib/offers/offerRules';
import type { Offer } from '../shared/offersEngine';

/**
 * seen-promotional-offers-task.md, phase 7: the shop's offers in force today
 * in this branch, in the shop's order -- for the order form and the till.
 * Kept in the browser so the till shows them offline too, and read again
 * when the connection comes back. Only what is shown: the server works the
 * offers out itself (app_active_offers) and its figure is what is saved.
 */
const key = (tenantId: string) => `seen.offers.${tenantId}`;

function readCache(tenantId: string): OfferRow[] {
  try {
    const raw = localStorage.getItem(key(tenantId));
    return raw ? (JSON.parse(raw) as OfferRow[]) : [];
  } catch {
    return [];
  }
}

export function inForce(rows: OfferRow[], branchId: string | null | undefined, today: string = shopToday()): Offer[] {
  return rows
    .filter((o) => offerStatus(o, today) === 'active')
    .filter((o) => !o.branch_ids?.length || !branchId || o.branch_ids.includes(branchId))
    .sort((a, b) => a.sort - b.sort)
    .map(rowToOffer);
}

export function useActiveOffers(tenantId: string | null | undefined, branchId?: string | null): Offer[] {
  const [rows, setRows] = useState<OfferRow[]>(() => (tenantId ? readCache(tenantId) : []));

  useEffect(() => {
    if (!tenantId) return;
    let alive = true;
    const load = async () => {
      const { data, error } = await supabase.from('offers').select('*').eq('tenant_id', tenantId).eq('is_active', true).order('sort');
      if (!alive || error) return;
      setRows((data ?? []) as OfferRow[]);
      try { localStorage.setItem(key(tenantId), JSON.stringify(data ?? [])); } catch { /* storage full or blocked: shown from memory */ }
    };
    void load();
    window.addEventListener('online', load);
    return () => { alive = false; window.removeEventListener('online', load); };
  }, [tenantId]);

  return useMemo(() => inForce(rows, branchId), [rows, branchId]);
}
