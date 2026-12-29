import { describe, it, expect, vi } from 'vitest';
import { withoutSwitchedOff, budgetLevel, createBudgetGuard, settingsChanges, keyChange } from './assistantControls';

// seen-assistant-admin-task.md, phase 3: what the founder switches off is gone from the server's tools (criterion 9),
// the budget's stop sends nothing to a provider (criterion 10) and a failed read never stops Salem, and the log of
// changes keeps before and after but never a key or the instructions' text (criterion 8).
const TOOLS = { getSalesSummary: 1, draftInventoryItem: 2, draftInventoryImport: 3 };

describe('the tool switches', () => {
  it('both on, or not read yet: every tool', () => {
    expect(Object.keys(withoutSwitchedOff(TOOLS, { tool_add_item: true, tool_excel_import: true }))).toEqual(Object.keys(TOOLS));
    expect(Object.keys(withoutSwitchedOff(TOOLS, undefined))).toEqual(Object.keys(TOOLS));
  });
  it('adding an item off: no item draft for the model to call', () => {
    expect(Object.keys(withoutSwitchedOff(TOOLS, { tool_add_item: false, tool_excel_import: true }))).toEqual(['getSalesSummary', 'draftInventoryImport']);
  });
  it('Excel off: no import draft', () => {
    expect(Object.keys(withoutSwitchedOff(TOOLS, { tool_add_item: true, tool_excel_import: false }))).toEqual(['getSalesSummary', 'draftInventoryItem']);
  });
});

describe('the budget', () => {
  it('its levels: 50, 80 and 100%, the highest reached', () => {
    expect(budgetLevel(29.99, 60)).toBeNull();
    expect(budgetLevel(30, 60)).toBe(50);
    expect(budgetLevel(48, 60)).toBe(80);
    expect(budgetLevel(60, 60)).toBe(100);
    expect(budgetLevel(90, 60)).toBe(100);
    expect(budgetLevel(90, null)).toBeNull();
  });

  const SET = { monthly_budget_sar: 60, budget_action: 'stop', usd_to_sar: 3.75 };
  const db = (costUsd: number | Error) => ({
    rpc: vi.fn(async () => (costUsd instanceof Error ? { data: null, error: costUsd } : { data: { cost_usd: costUsd }, error: null })),
  });

  it('«stop» at 100%: stopped; under it, not', async () => {
    expect(await createBudgetGuard().stopped(db(16), SET)).toBe(true); // 16 × 3.75 = 60 riyals
    expect(await createBudgetGuard().stopped(db(15.99), SET)).toBe(false);
  });
  it('«alert», or no budget: never stopped, and nothing is read', async () => {
    const d = db(100);
    expect(await createBudgetGuard().stopped(d, { ...SET, budget_action: 'alert' })).toBe(false);
    expect(await createBudgetGuard().stopped(d, { ...SET, monthly_budget_sar: null })).toBe(false);
    expect(d.rpc).not.toHaveBeenCalled();
  });
  it('the month is read once a minute, not on every message', async () => {
    let now = 0;
    const guard = createBudgetGuard(60_000, () => now);
    const d = db(1);
    await guard.stopped(d, SET);
    now = 59_000;
    await guard.stopped(d, SET);
    expect(d.rpc).toHaveBeenCalledTimes(1);
    now = 61_000;
    await guard.stopped(d, SET);
    expect(d.rpc).toHaveBeenCalledTimes(2);
  });
  it('a failed read: Salem goes on', async () => {
    const d = db(new Error('down'));
    expect(await createBudgetGuard().stopped(d, SET)).toBe(false);
    const thrown = { rpc: vi.fn(async () => { throw new Error('network'); }) };
    expect(await createBudgetGuard().stopped(thrown, SET)).toBe(false);
  });
});

describe('the log of changes', () => {
  const before = { daily_message_limit: 100, active_model: 'gemini-3.6-flash', system_prompt: 'قديم', monthly_budget_sar: null, budget_action: 'alert', voice_enabled: false };
  it('each changed field once, before and after; the same value is no change', () => {
    const rows = settingsChanges(before, { ...before, daily_message_limit: 200, active_model: 'gemini-3.5-flash-lite', monthly_budget_sar: 60 }, 'a@example.invalid');
    expect(rows).toEqual([
      { changed_by: 'a@example.invalid', field: 'active_model', old_value: 'gemini-3.6-flash', new_value: 'gemini-3.5-flash-lite' },
      { changed_by: 'a@example.invalid', field: 'daily_message_limit', old_value: '100', new_value: '200' },
      { changed_by: 'a@example.invalid', field: 'monthly_budget_sar', old_value: null, new_value: '60' },
    ]);
    expect(settingsChanges(before, { ...before }, null)).toEqual([]);
    expect(settingsChanges({ temperature: '0.30' }, { temperature: 0.3 }, null)).toEqual([]);
  });
  it('the instructions: that they changed, never their text', () => {
    expect(settingsChanges(before, { ...before, system_prompt: 'جديد' }, null)).toEqual([{ changed_by: null, field: 'system_prompt', old_value: null, new_value: null }]);
  });
  it('a key: that it changed, never the key', () => {
    expect(keyChange('gemini', 'a@example.invalid')).toEqual({ changed_by: 'a@example.invalid', field: 'api_key:gemini', old_value: null, new_value: null });
  });
});

describe('the chat route', () => {
  it('at 100% with «stop», it refuses before it reads the question or calls a provider (criterion 10)', async () => {
    const { readFileSync } = await import('node:fs');
    const path = await import('node:path');
    const route = readFileSync(path.resolve(__dirname, 'routes/assistant.ts'), 'utf8');
    const chat = route.slice(route.indexOf('app.post("/api/chat"'));
    const refusal = chat.indexOf("'budget_reached'");
    expect(chat.indexOf('budgetGuard.stopped(')).toBeGreaterThan(0);
    expect(chat.indexOf('budgetGuard.stopped(')).toBeLessThan(refusal);
    expect(refusal).toBeLessThan(chat.indexOf('req.body'));
    expect(refusal).toBeLessThan(chat.indexOf('streamText'));
    expect(chat).toContain('SALEM_ERRORS.budgetStopped');
  });
});

describe('what Salem is told', () => {
  it('nothing when both are on; a line for each one off, naming no tool to call', async () => {
    const { switchedOffNote } = await import('./assistantControls');
    expect(switchedOffNote({ tool_add_item: true, tool_excel_import: true })).toBe('');
    expect(switchedOffNote(undefined)).toBe('');
    const off = switchedOffNote({ tool_add_item: false, tool_excel_import: false });
    expect(off).toContain('إضافة صنف بالكلام موقفة');
    expect(off).toContain('ملف إكسل موقفة');
    expect(off).not.toContain('draftInventory');
  });
  it('the stop\'s words are the founder\'s (question 6)', async () => {
    const { SALEM_ERRORS } = await import('./salemTexts');
    expect(SALEM_ERRORS.budgetStopped).toBe('سالم متوقف مؤقتاً، نرجّعه قريب.');
  });
});

describe('the new settings, as sent by the page', () => {
  it('only what is sent is changed, in the table\'s names', async () => {
    const { parseControls } = await import('./assistantControls');
    expect(parseControls({})).toEqual({ ok: true, patch: {} });
    expect(parseControls({ toolAddItem: false, voiceEnabled: true, voiceMaxSeconds: 90, voiceModel: '', monthlyBudgetSar: 60.456, budgetAction: 'stop' })).toEqual({
      ok: true,
      patch: { tool_add_item: false, voice_enabled: true, voice_max_seconds: 90, voice_model: null, monthly_budget_sar: 60.46, budget_action: 'stop' },
    });
    expect(parseControls({ monthlyBudgetSar: null, voiceModel: 'gemini-3.5-flash-lite' })).toEqual({ ok: true, patch: { monthly_budget_sar: null, voice_model: 'gemini-3.5-flash-lite' } });
  });
  it('refused with a reason, whatever a client sends', async () => {
    const { parseControls } = await import('./assistantControls');
    for (const bad of [{ voiceMaxSeconds: 9 }, { voiceMaxSeconds: 121 }, { voiceMaxSeconds: 30.5 }, { voiceModel: 'a model; drop' }, { monthlyBudgetSar: 0 },
      { monthlyBudgetSar: -5 }, { monthlyBudgetSar: 'lots' }, { budgetAction: 'pause' }, { toolAddItem: 'no' }]) {
      const out = parseControls(bad);
      expect(out.ok, JSON.stringify(bad)).toBe(false);
      if (!out.ok) expect(out.error).toMatch(/[\u0600-\u06FF]/);
    }
  });
});
