import { supabase } from '../../lib/supabase/client';

/**
 * The platform admin's leads (seen-seo-home-landing-pages-task.md phase 4
 * item 5, seen-trust-compliance-task.md phase 5 item 6): «احجز عرضاً» and
 * «سجل اهتمامك», grouped by where they came from. RLS lets only the platform
 * admin read them and move their status (20270215000000_leads_waitlist.sql).
 */
export interface Lead {
  id: string; name: string; phone: string; business_type: string | null;
  source: string | null; status: string | null; city: string | null; interest: string | null; created_at: string;
}

/** What the admin sets; 'slg' (a demo nobody followed up within 24 hours) and 'waitlist' still count as new. */
export const LEAD_STATUSES = ['new', 'contacted', 'closed'] as const;
export const isNewLead = (l: Pick<Lead, 'status'>) => !l.status || ['new', 'slg', 'waitlist'].includes(l.status);
export const shownStatus = (l: Pick<Lead, 'status'>) => (isNewLead(l) ? 'new' : l.status!);

const SOURCE_ORDER = ['landing_demo', 'waitlist_womens', 'waitlist_curtains'];

/** By source (demo requests first, then each waiting page), newest first within each. */
export function groupBySource(leads: Lead[]): Array<{ source: string; leads: Lead[] }> {
  const groups = new Map<string, Lead[]>();
  for (const l of [...leads].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const key = l.source || 'landing';
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  const rank = (s: string) => (SOURCE_ORDER.includes(s) ? SOURCE_ORDER.indexOf(s) : SOURCE_ORDER.length);
  return [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b)).map(([source, list]) => ({ source, leads: list }));
}

export async function fetchLeads(): Promise<Lead[]> {
  const { data, error } = await supabase.from('leads')
    .select('id, name, phone, business_type, source, status, city, interest, created_at')
    .order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  return (data ?? []) as Lead[];
}

export async function setLeadStatus(id: string, status: (typeof LEAD_STATUSES)[number]): Promise<void> {
  const { error } = await supabase.from('leads').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}
