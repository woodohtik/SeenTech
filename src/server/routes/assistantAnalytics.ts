import type express from 'express';
import { authenticate, authorize } from '../middleware/authMiddleware.ts';
import { supabaseAdmin } from '../supabase-admin.ts';
import { logger } from '../logger.ts';
import { registerAssistantUnansweredRoutes } from './assistantUnanswered';

/* seen-assistant-admin-task.md, phase 2: what the assistant centre (/admin/assistant-settings) reads and writes.
   The super admin only (founder question 1). Everything is read in one database call (assistant_analytics,
   server only); a price is added (a used one is never changed: the database refuses), a month's bill and the
   exchange rate are saved, and each change goes to the platform's log with its value before and after. */

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROVIDERS = new Set(['gemini', 'openai', 'groq', 'anthropic']);
const MODEL = /^[a-z0-9][a-z0-9.\-_:/]{0,79}$/i;
const usd = (v: unknown, max = 1000) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined);

export function parsePeriod(q: any): { from: string; to: string; tenant: string | null } | null {
  const from = String(q?.from ?? ''), to = String(q?.to ?? '');
  if (!DAY.test(from) || !DAY.test(to) || to < from) return null;
  if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > 400) return null;
  const tenant = q?.tenant ? String(q.tenant) : null;
  if (tenant && !UUID.test(tenant)) return null;
  return { from, to, tenant };
}

export function parsePrice(b: any) {
  if (!PROVIDERS.has(b?.provider) || typeof b?.model !== 'string' || !MODEL.test(b.model) || !DAY.test(String(b?.effectiveFrom ?? ''))) return null;
  const input = usd(b.inputUsd), output = usd(b.outputUsd);
  if (input === undefined || output === undefined) return null;
  const optional = (v: unknown) => (v === undefined || v === null || v === '' ? null : usd(v));
  const cached = optional(b.cachedUsd), audio = optional(b.audioUsd);
  if (cached === undefined || audio === undefined) return null;
  const source = typeof b.source === 'string' && b.source.trim() ? b.source.trim().slice(0, 200) : null;
  return { provider: b.provider, model: b.model, effective_from: b.effectiveFrom, input_usd: input, cached_usd: cached, audio_usd: audio, output_usd: output, source };
}

export function parseBill(b: any): { month: string; provider: string; amount_usd: number } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(b?.month ?? ''));
  const amount = usd(b?.amountUsd, 1_000_000);
  if (!m || !PROVIDERS.has(b?.provider) || amount === undefined) return null;
  return { month: `${m[1]}-${m[2]}-01`, provider: b.provider, amount_usd: amount };
}

export function parseRate(b: any): number | null {
  const v = b?.usdToSar;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 100 ? v : null;
}

async function log(req: any, action: string, details: string) {
  const { error } = await supabaseAdmin.from('saas_security_logs').insert({ user_id: req.user?.uid, user_email: req.user?.email, action, details });
  if (error) logger.warn({ err: error }, '[saas_security_logs] insert failed');
}

const fail = (res: any, where: string, err: unknown) => {
  logger.error({ err }, `[assistant-analytics] ${where}`);
  return res.status(500).json({ error: 'internal' });
};

export function registerAssistantAnalyticsRoutes(app: express.Express) {
  const admin = [authenticate, authorize(['super_admin'])];

  app.get('/api/super-admin/assistant-analytics', ...admin, async (req: any, res) => {
    const period = parsePeriod(req.query);
    if (!period) return res.status(400).json({ error: 'bad_period' });
    const { data, error } = await supabaseAdmin.rpc('assistant_analytics', { p_from: period.from, p_to: period.to, p_tenant: period.tenant });
    if (error) return fail(res, 'read', error);
    return res.json(data);
  });

  app.post('/api/super-admin/assistant-prices', ...admin, async (req: any, res) => {
    const price = parsePrice(req.body);
    if (!price) return res.status(400).json({ error: 'bad_price' });
    const { error } = await supabaseAdmin.from('assistant_model_prices').insert({ ...price, added_by: req.user?.email ?? req.user?.uid ?? null });
    if ((error as any)?.code === '23505') return res.status(409).json({ code: 'price_exists' });
    if (error) return fail(res, 'price', error);
    await log(req, 'assistant_price_added', `${price.provider} ${price.model} from ${price.effective_from}: in ${price.input_usd}, cached ${price.cached_usd ?? '-'}, audio ${price.audio_usd ?? '-'}, out ${price.output_usd}`);
    return res.status(201).json({ ok: true });
  });

  app.put('/api/super-admin/assistant-bills', ...admin, async (req: any, res) => {
    const bill = parseBill(req.body);
    if (!bill) return res.status(400).json({ error: 'bad_bill' });
    const { error } = await supabaseAdmin.from('assistant_provider_bills')
      .upsert({ ...bill, entered_by: req.user?.email ?? req.user?.uid ?? null, updated_at: new Date().toISOString() }, { onConflict: 'month,provider' });
    if (error) return fail(res, 'bill', error);
    await log(req, 'assistant_bill_saved', `${bill.provider} ${bill.month.slice(0, 7)}: ${bill.amount_usd} USD`);
    return res.json({ ok: true });
  });

  app.put('/api/super-admin/assistant-rate', ...admin, async (req: any, res) => {
    const rate = parseRate(req.body);
    if (rate === null) return res.status(400).json({ error: 'bad_rate' });
    const { data: before } = await supabaseAdmin.from('assistant_settings').select('usd_to_sar').eq('id', 'global').maybeSingle();
    const { error } = await supabaseAdmin.from('assistant_settings').update({ usd_to_sar: rate }).eq('id', 'global');
    if (error) return fail(res, 'rate', error);
    await log(req, 'assistant_rate_updated', `usd_to_sar: ${(before as any)?.usd_to_sar ?? '-'} → ${rate}`);
    return res.json({ ok: true });
  });
  registerAssistantUnansweredRoutes(app); // phase 4: «ما رد عليها» and the taught answers
}
