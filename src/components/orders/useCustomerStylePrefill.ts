import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { STYLE_PREF_KEYS, mergeStylePrefs, offeredStylePrefs, stylePrefsOf, type StylePrefs } from '../../utils/customerStylePrefs';
import { useStyleOptions } from '../../hooks/useStyleOptions';

/**
 * seen-merchant-trial-test-2026-11-26.md, phase 2 item 3 (question 4's
 * default): choosing a customer fills the order's lines with their saved
 * preferences (new lines too), and says so; after the order, its choices
 * become the customer's preferences.
 * seen-order-one-page-customer-task.md, Q2: the customer may be chosen after the
 * pieces -- a preference fills a slot only when it is empty (getLineValue), so
 * what the staff member chose stays.
 */
export function useCustomerStylePrefill(opts: {
  customer: { id: string; name: string; measurements?: Record<string, unknown> | null } | undefined;
  lineCount: number;
  setLineValue: (index: number, key: string, value: string) => void;
  /** What a slot holds now; left out, every slot counts as empty. */
  getLineValue?: (index: number, key: string) => unknown;
}) {
  const { customer, lineCount, setLineValue, getLineValue } = opts;
  const prefsRef = useRef<StylePrefs>({});
  // A group the shop hid is not filled in (seen-splash-pickers-style-groups-google-signup-task.md, question 5).
  const { groups } = useStyleOptions();
  const hiddenKey = groups.filter((g) => g.hidden).map((g) => g.key).join(',');
  const hiddenGroups = useMemo(() => new Set(hiddenKey ? hiddenKey.split(',') : []), [hiddenKey]);
  const [filledFor, setFilledFor] = useState<string | null>(null);
  // The customer whose preferences are in the lines (or who has none): a piece's page reads its line once, when it opens.
  const [settledFor, setSettledFor] = useState<string | null>(null);

  useEffect(() => {
    const prefs = offeredStylePrefs(stylePrefsOf(customer?.measurements as Record<string, unknown> | null), hiddenGroups);
    prefsRef.current = prefs;
    if (!customer || Object.keys(prefs).length === 0) { setFilledFor(null); setSettledFor(customer?.id ?? null); return; }
    for (let i = 0; i < lineCount; i++) {
      for (const key of STYLE_PREF_KEYS) if (prefs[key] && !getLineValue?.(i, key)) setLineValue(i, key, prefs[key]!);
    }
    setFilledFor(customer.name);
    setSettledFor(customer.id);
    // Only a new customer choice fills the lines; editing a line keeps the edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer?.id]);

  return {
    /** The preferences of the chosen customer, for a line added afterwards. */
    prefs: () => prefsRef.current,
    /** "Faisal's preferences were filled in" -- the customer's name, or null. */
    filledFor,
    /** The chosen customer's preferences are in the lines: a piece's page may open. */
    settled: !!customer && settledFor === customer.id,
  };
}

/** After a saved order: its first line's style choices become the customer's preferences (best effort). */
export async function rememberCustomerStylePrefs(tenantId: string, customerId: string, line: Record<string, unknown>): Promise<void> {
  const { data } = await supabase.from('customers').select('measurements').eq('tenant_id', tenantId).eq('id', customerId).maybeSingle();
  const current = ((data as { measurements?: Record<string, unknown> } | null)?.measurements) || {};
  const merged = mergeStylePrefs(current, line);
  if (JSON.stringify(merged) === JSON.stringify(current)) return;
  await supabase.from('customers').update({ measurements: merged }).eq('tenant_id', tenantId).eq('id', customerId);
}
