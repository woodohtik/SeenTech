import { useCallback, useEffect, useMemo, useState } from 'react';
import { useActiveOffers } from './useActiveOffers';
import { cartOffers, type CartOffers } from '../lib/offers/offersCart';
import type { OfferLine } from '../shared/offersEngine';

/**
 * seen-promotional-offers-task.md, phase 7: the offers on the lines being
 * entered (the order form, the till) -- what applies, «بدون عرض», and each
 * line's share for the totals. `excluded` is sent with the save; the server
 * works the offers out again and keeps its own figure.
 */
export function useCartOffers(tenantId: string | null | undefined, branchId: string | null | undefined, lines: OfferLine[]) {
  const offers = useActiveOffers(tenantId, branchId);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(() => new Set());
  const empty = lines.length === 0;
  // A new cart starts with every offer.
  useEffect(() => { if (empty) setExcluded(new Set()); }, [empty]);
  const result: CartOffers = useMemo(() => cartOffers(lines, offers, excluded), [lines, offers, excluded]);
  const toggle = useCallback((id: string) => setExcluded((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  }), []);
  return { offers: result, toggle, excluded: [...excluded] };
}
