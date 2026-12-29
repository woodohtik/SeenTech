import { randomUUID } from 'crypto';
import { z } from 'zod';

/**
 * POST /api/leads (seen-seo-home-landing-pages-task.md, phase 4;
 * seen-trust-compliance-task.md, phase 5): «سجل اهتمامك» on the two waiting
 * pages and «احجز عرضاً» on the landing page. Checked here, written with the
 * server's key (the browser no longer writes public.leads), read by the
 * platform admin only (/admin/leads).
 */

/** The kinds of work each waiting page offers (its form's closed list; the labels are in content/pages). */
export const WAITLIST_INTEREST = {
  waitlist_womens: ['abayas', 'dresses', 'both'],
} as const;
// waitlist_curtains is gone (seen-clothing-direction-task.md, phase 2): no new request for curtains and upholstery.
// The requests already in keep their names in the inbox and the sheet (leadsData.ts, leadSinks).

/** The landing form's activities, as its options are written (Arabic and English). */
const ACTIVITY: Record<string, string> = {
  'خياطة رجالية': 'mens', "Men's Tailoring": 'mens',
  'خياطة نسائية': 'womens', "Women's Tailoring": 'womens',
  'محل أقمشة': 'fabric', 'Fabric Store': 'fabric',
  'ملابس متخصصة': 'specialty', 'Specialty Clothing': 'specialty',
};

/** A Saudi mobile as 05XXXXXXXX (from 05.., 5.., 9665.., +9665.., with spaces). */
export function saudiMobile(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, '').replace(/^\+/, '');
  const local = digits.startsWith('966') ? `0${digits.slice(3)}` : digits.startsWith('5') ? `0${digits}` : digits;
  return /^05\d{8}$/.test(local) ? local : null;
}

const name = z.string().trim().min(2).max(80);
const phone = z.string().transform((v, ctx) => saudiMobile(v) ?? (ctx.addIssue({ code: 'custom', message: 'phone' }), z.NEVER));
const base = { name, phone, website: z.string().optional() };
const Waitlist = (kind: keyof typeof WAITLIST_INTEREST) => z.object({
  kind: z.literal(kind), ...base,
  city: z.string().trim().min(2).max(60),
  interest: z.enum(WAITLIST_INTEREST[kind]),
});
const Lead = z.discriminatedUnion('kind', [
  Waitlist('waitlist_womens'),
  z.object({ kind: z.literal('landing_demo'), ...base, activity: z.string().refine((a) => a in ACTIVITY) }),
]);

export interface LeadRow {
  source: string; status: 'waitlist' | 'new'; name: string; phone: string;
  city: string | null; interest: string | null; business_type: string;
}

export type ParsedLead = { ok: true; lead: LeadRow } | { ok: true; bot: true } | { ok: false };

export function parseLead(body: unknown): ParsedLead {
  // The hidden field only a bot fills (no third-party CAPTCHA): answer as if saved.
  if (body && typeof body === 'object' && typeof (body as { website?: unknown }).website === 'string' && (body as { website: string }).website.trim()) {
    return { ok: true, bot: true };
  }
  const r = Lead.safeParse(body);
  if (!r.success) return { ok: false };
  const v = r.data;
  if (v.kind === 'landing_demo') {
    return { ok: true, lead: { source: v.kind, status: 'new', name: v.name, phone: v.phone, city: null, interest: null, business_type: ACTIVITY[v.activity] } };
  }
  return {
    ok: true,
    lead: { source: v.kind, status: 'waitlist', name: v.name, phone: v.phone, city: v.city, interest: v.interest, business_type: 'womens' },
  };
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Writes the lead; the same phone on the same form within 24 hours updates its row instead.
 * Resolves to the row's id (seen-leads-sheet-crm-task.md: it is sent on from there).
 */
export async function saveLead(db: any, lead: LeadRow, privacyVersion: string, now = new Date(), newId: () => string = randomUUID): Promise<string> {
  const { data: recent, error } = await db.from('leads').select('id')
    .eq('phone', lead.phone).eq('source', lead.source)
    .gte('created_at', new Date(now.getTime() - DAY).toISOString())
    .order('created_at', { ascending: false }).limit(1);
  if (error) throw error;
  if (recent && recent.length) {
    const { error: e } = await db.from('leads')
      .update({ name: lead.name, city: lead.city, interest: lead.interest, business_type: lead.business_type, updated_at: now.toISOString() })
      .eq('id', recent[0].id);
    if (e) throw e;
    return recent[0].id;
  }
  const id = newId();
  const { error: e } = await db.from('leads').insert({ id, ...lead, privacy_version: privacyVersion });
  if (e) throw e;
  return id;
}
