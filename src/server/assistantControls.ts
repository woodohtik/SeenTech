import { logger } from './logger.ts';

/* seen-assistant-admin-task.md, phase 3: the founder's switches and budget, as the server applies them.
   - A tool switched off is taken out of the tools the model is given: it cannot be called, whatever is asked
     (criterion 9), not only hidden on the page.
   - The budget's «stop» reads this month's cost at most once a minute; at 100% nothing goes to a provider
     (criterion 10). If the read fails, Salem goes on: a lost read must not stop every shop.
   - The log of changes: each field's before and after, who and when. A key and the instructions' text are
     never copied -- their line says only that they changed (criterion 8). */

export interface Switches { tool_add_item?: boolean | null; tool_excel_import?: boolean | null }

/** The tools without those switched off. A switch not read (undefined) is on, as before phase 3. */
export function withoutSwitchedOff<T extends Record<string, unknown>>(tools: T, s?: Switches | null): T {
  const out: Record<string, unknown> = { ...tools };
  if (s?.tool_add_item === false) delete out.draftInventoryItem;
  if (s?.tool_excel_import === false) delete out.draftInventoryImport;
  return out as T;
}

/** The highest of 50, 80 and 100% of the budget reached; null below 50%, or with no budget. */
export function budgetLevel(costSar: number, budgetSar: number | null | undefined): 50 | 80 | 100 | null {
  const budget = Number(budgetSar);
  if (!budget || budget <= 0) return null;
  const share = costSar / budget;
  return share >= 1 ? 100 : share >= 0.8 ? 80 : share >= 0.5 ? 50 : null;
}

export interface BudgetSettings { monthly_budget_sar?: number | string | null; budget_action?: string | null; usd_to_sar?: number | string | null }
type Rpc = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> };

export function createBudgetGuard(ttlMs = 60_000, now: () => number = Date.now) {
  let cached: { at: number; costUsd: number } | null = null;
  async function monthCostUsd(db: Rpc): Promise<number | null> {
    if (cached && now() - cached.at < ttlMs) return cached.costUsd;
    try {
      const { data, error } = await db.rpc('assistant_month_cost');
      if (error) throw error;
      cached = { at: now(), costUsd: Number(data?.cost_usd) || 0 };
      return cached.costUsd;
    } catch (err) {
      logger.warn({ err }, '[assistant-budget] reading the month failed; Salem goes on');
      return null;
    }
  }
  return {
    /** True when the budget is set to stop Salem and this month has reached it. */
    async stopped(db: Rpc, s: BudgetSettings | null | undefined): Promise<boolean> {
      const budget = Number(s?.monthly_budget_sar);
      if (!budget || budget <= 0 || s?.budget_action !== 'stop') return false;
      const cost = await monthCostUsd(db);
      if (cost === null) return false;
      return budgetLevel(cost * (Number(s?.usd_to_sar) || 3.75), budget) === 100;
    },
    clear() { cached = null; },
  };
}
export const budgetGuard = createBudgetGuard();

/** The settings logged when they change, in the order the page shows them. */
export const LOGGED_SETTINGS = [
  'is_enabled', 'active_provider', 'active_model', 'system_prompt', 'temperature', 'max_tokens', 'daily_message_limit',
  'tool_add_item', 'tool_excel_import', 'voice_enabled', 'voice_max_seconds', 'voice_model', 'monthly_budget_sar', 'budget_action',
] as const;
const NOT_COPIED = new Set(['system_prompt']);

export interface ChangeRow { changed_by: string | null; field: string; old_value: string | null; new_value: string | null }
const shown = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : v;
  return String(n).slice(0, 200);
};

/** One line per setting that changed (by value: 0.30 and 0.3 are the same), sorted by name. */
export function settingsChanges(before: Record<string, unknown>, after: Record<string, unknown>, by: string | null): ChangeRow[] {
  return [...LOGGED_SETTINGS].sort()
    .filter((f) => f in after && shown(before[f]) !== shown(after[f]))
    .map((f) => (NOT_COPIED.has(f)
      ? { changed_by: by, field: f, old_value: null, new_value: null }
      : { changed_by: by, field: f, old_value: shown(before[f]), new_value: shown(after[f]) }));
}

/** A provider's key changed: the line says so, and nothing of the key. */
export const keyChange = (provider: string, by: string | null): ChangeRow => ({ changed_by: by, field: `api_key:${provider}`, old_value: null, new_value: null });

/** What Salem is told when a tool is switched off, so it says so instead of reaching for it. Empty when both are on. */
export function switchedOffNote(s?: Switches | null): string {
  const lines: string[] = [];
  if (s?.tool_add_item === false) lines.push('- إضافة صنف بالكلام موقفة الحين من إدارة سين: لو طُلب منك تضيف صنف، قل إن هالخدمة موقفة الحين ويقدر يضيفه من شاشة المخزون، واعرض guidedTour. لا تجهّز مسودة.');
  if (s?.tool_excel_import === false) lines.push('- الإضافة من ملف إكسل موقفة الحين من إدارة سين: لو جاك ملخص ملف، قل إن هالخدمة موقفة الحين ويقدر يضيف الأصناف من شاشة المخزون. لا تجهّز مسودة.');
  return lines.length ? `\n\n${lines.join('\n')}` : '';
}

const CONTROL_SWITCHES = { toolAddItem: 'tool_add_item', toolExcelImport: 'tool_excel_import', voiceEnabled: 'voice_enabled' } as const;
export type ParsedControls = { ok: true; patch: Record<string, unknown> } | { ok: false; error: string };

/** Phase 3's settings from the page's body: only those sent, checked as the table checks them, in its names. */
export function parseControls(b: Record<string, unknown> | null | undefined): ParsedControls {
  const patch: Record<string, unknown> = {};
  const body = b ?? {};
  for (const [key, column] of Object.entries(CONTROL_SWITCHES)) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== 'boolean') return { ok: false, error: 'قيمة المفتاح لازم تكون شغّال أو مطفي' };
    patch[column] = body[key];
  }
  if (body.voiceMaxSeconds !== undefined) {
    const v = Number(body.voiceMaxSeconds);
    if (!Number.isInteger(v) || v < 10 || v > 120) return { ok: false, error: 'أطول تسجيل من 10 إلى 120 ثانية' };
    patch.voice_max_seconds = v;
  }
  if (body.voiceModel !== undefined) {
    const v = body.voiceModel === null ? '' : String(body.voiceModel).trim();
    if (v && !/^[A-Za-z0-9._:/-]{1,80}$/.test(v)) return { ok: false, error: 'اسم نموذج التحويل غير صحيح' };
    patch.voice_model = v || null;
  }
  if (body.monthlyBudgetSar !== undefined) {
    const raw = body.monthlyBudgetSar;
    if (raw === null || raw === '') patch.monthly_budget_sar = null;
    else {
      const v = Number(raw);
      if (!Number.isFinite(v) || v <= 0 || v >= 10_000_000) return { ok: false, error: 'الميزانية رقم أكبر من صفر، أو فاضية لبدون ميزانية' };
      patch.monthly_budget_sar = Math.round(v * 100) / 100;
    }
  }
  if (body.budgetAction !== undefined) {
    if (body.budgetAction !== 'alert' && body.budgetAction !== 'stop') return { ok: false, error: 'لو وصلت الميزانية: نبهني بس، أو وقّف سالم' };
    patch.budget_action = body.budgetAction;
  }
  return { ok: true, patch };
}

/** Phase 3's settings as the page reads them (the table's names to the page's). */
export function controlsOut(row: Record<string, any> | null | undefined) {
  const r = row ?? {};
  return {
    toolAddItem: r.tool_add_item !== false,
    toolExcelImport: r.tool_excel_import !== false,
    voiceEnabled: r.voice_enabled === true,
    voiceMaxSeconds: Number(r.voice_max_seconds) || 120,
    voiceModel: r.voice_model ?? null,
    monthlyBudgetSar: r.monthly_budget_sar === null || r.monthly_budget_sar === undefined ? null : Number(r.monthly_budget_sar),
    budgetAction: r.budget_action === 'stop' ? 'stop' : 'alert',
    usdToSar: Number(r.usd_to_sar) || 3.75,
  };
}
