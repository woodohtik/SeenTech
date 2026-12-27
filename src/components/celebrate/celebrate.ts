import { supabase } from '../../lib/supabase/client';
import { topMilestone, type CelebrationContext, type MilestoneKey } from './milestones';

export interface Celebration { key: MilestoneKey; ctx: CelebrationContext }

type Listener = (c: Celebration) => void;
const listeners = new Set<Listener>();
let pending: Celebration[] = [];

async function claim(key: MilestoneKey): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('claim_milestone', { p_key: key });
    return !error && data === true;
  } catch {
    return false; // no connection: nothing shows, and no retry (seen-first-time-celebrations-task.md, phase 2)
  }
}

/**
 * Call right after a save that worked. The shop's first time (claim_milestone answers true) shows
 * «مبروك»; several at once are all claimed and the most important shows. Never throws.
 * Saved before the app is on screen (the required setup): kept until CelebrationProvider listens.
 */
export async function celebrate(keys: MilestoneKey | MilestoneKey[], ctx: CelebrationContext = {}): Promise<MilestoneKey | null> {
  const list = Array.isArray(keys) ? keys : [keys];
  const claimed = await Promise.all(list.map(async (k) => ((await claim(k)) ? k : null)));
  const top = topMilestone(claimed.filter((k): k is MilestoneKey => k !== null));
  if (!top) return null;
  const item: Celebration = { key: top, ctx };
  if (listeners.size) listeners.forEach((l) => l(item));
  else pending.push(item);
  return top;
}

/**
 * A stock item just saved: the first fabric (inventory_items.category 'fabric', not a service); in a ready-made
 * shop, its first product (any piece that is not a service -- seen-ready-made-vertical-task.md, question 5).
 */
export function celebrateStockItem(item: { category?: string | null; is_service?: boolean | null } | null | undefined, readyMade = false) {
  if (!item || item.is_service) return Promise.resolve(null);
  if (readyMade) return celebrate('first_product');
  return item.category === 'fabric' ? celebrate('first_fabric') : Promise.resolve(null);
}

export function onCelebration(listener: Listener): () => void {
  listeners.add(listener);
  const waiting = pending;
  pending = [];
  waiting.forEach((c) => listener(c));
  return () => { listeners.delete(listener); };
}

/** Tests only. */
export function resetCelebrations() {
  listeners.clear();
  pending = [];
}
