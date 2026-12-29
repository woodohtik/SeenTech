import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./assistantCrypto.ts', () => ({ decryptApiKey: (s: string) => `plain:${s}` }));

import {
  loadAssistantSettings,
  loadProviderCandidates,
  loadVerticalContext,
  beginAssistantTurn,
  clearAssistantTurnCache,
} from './assistantTurn';

// seen-assistant-speed-task.md, phase 2: what every assistant turn reads
// before the model is kept for 60 seconds in the function's memory, and the
// start of the turn is one database call.

/** A tiny stand-in for the Supabase client: counts reads per table. */
function fakeDb(tables: Record<string, any>, rpc?: (name: string, args: any) => any) {
  const reads: Record<string, number> = {};
  const chain = (table: string) => {
    reads[table] = (reads[table] ?? 0) + 1;
    const result = typeof tables[table] === 'function' ? tables[table]() : tables[table];
    const q: any = {
      select: () => q, eq: () => q, in: () => q, order: () => q,
      maybeSingle: async () => result,
      then: (ok: any, bad: any) => Promise.resolve(result).then(ok, bad),
    };
    return q;
  };
  return { reads, from: chain, rpc: vi.fn(async (name: string, args: any) => rpc?.(name, args)) };
}

const SETTINGS = { id: 'global', is_enabled: true, active_provider: 'gemini', active_model: 'gemini-3.5-flash-lite', fallback_order: [], daily_message_limit: 200 };

beforeEach(() => clearAssistantTurnCache());

describe('the assistant turn caches', () => {
  it('reads the settings once for many turns, and again after a save', async () => {
    const db = fakeDb({ assistant_settings: { data: SETTINGS, error: null }, assistant_answers: { data: [], error: null } });
    expect(await loadAssistantSettings(db)).toEqual({ ...SETTINGS, taught_answers: '' });
    await loadAssistantSettings(db);
    expect(db.reads.assistant_settings).toBe(1);
    clearAssistantTurnCache(); // what saving the settings does
    await loadAssistantSettings(db);
    expect(db.reads.assistant_settings).toBe(2);
  });

  it('the taught answers (admin task, phase 4) come with the settings; unread, the turn goes on without them', async () => {
    const taught = await loadAssistantSettings(fakeDb({ assistant_settings: { data: SETTINGS, error: null }, assistant_answers: { data: [{ question: 'كيف أصدّر الزباين؟', answer: 'من «تصدير».' }], error: null } }));
    expect(taught?.taught_answers).toContain('كيف أصدّر الزباين؟');
    clearAssistantTurnCache();
    expect(await loadAssistantSettings(fakeDb({ assistant_settings: { data: SETTINGS, error: null }, assistant_answers: { data: null, error: { message: 'x' } } }))).toEqual({ ...SETTINGS, taught_answers: '' });
    clearAssistantTurnCache();
    expect(await loadAssistantSettings(fakeDb({ assistant_settings: { data: SETTINGS, error: null } }))).toEqual({ ...SETTINGS, taught_answers: '' });
  });

  it('keeps no settings that could not be read', async () => {
    const db = fakeDb({ assistant_settings: { data: null, error: { message: 'x' } } });
    expect(await loadAssistantSettings(db)).toBeNull();
    expect(await loadAssistantSettings(db)).toBeNull();
    expect(db.reads.assistant_settings).toBe(2);
  });

  it('decrypts the provider keys once, and only the configured ones', async () => {
    const db = fakeDb({
      assistant_provider_credentials: {
        data: [
          { provider_key: 'gemini', api_key_encrypted: 'enc-g', is_configured: true },
          { provider_key: 'groq', api_key_encrypted: 'enc-q', is_configured: false },
        ],
        error: null,
      },
    });
    const settings = { ...SETTINGS, fallback_order: ['groq'] };
    const first = await loadProviderCandidates(db, settings);
    expect(first).toEqual([{ providerKey: 'gemini', modelName: 'gemini-3.5-flash-lite', apiKey: 'plain:enc-g' }]);
    await loadProviderCandidates(db, settings);
    expect(db.reads.assistant_provider_credentials).toBe(1);
  });

  it('a different active model is its own entry', async () => {
    const db = fakeDb({ assistant_provider_credentials: { data: [{ provider_key: 'gemini', api_key_encrypted: 'e', is_configured: true }], error: null } });
    await loadProviderCandidates(db, SETTINGS);
    const other = await loadProviderCandidates(db, { ...SETTINGS, active_model: 'gemini-3.6-flash' });
    expect(other[0].modelName).toBe('gemini-3.6-flash');
    expect(db.reads.assistant_provider_credentials).toBe(2);
  });

  it('reads an activity and its stages once per activity', async () => {
    const db = fakeDb({
      verticals: { data: { name_ar: 'خياطة رجالية' }, error: null },
      vertical_workflow_stages: { data: [{ stage_key: 'cut', label_ar: 'قص', phase: 'work', sort: 1 }], error: null },
    });
    const a = await loadVerticalContext(db, 'mens_tailoring');
    expect(a).toEqual({ nameAr: 'خياطة رجالية', stages: [{ stage_key: 'cut', label_ar: 'قص', phase: 'work', sort: 1 }], capabilities: null }); // a ready-made shop's tell Salem it sells from the POS
    await loadVerticalContext(db, 'mens_tailoring');
    expect(db.reads.verticals).toBe(1);
    await loadVerticalContext(db, 'womens_tailoring');
    expect(db.reads.verticals).toBe(2);
  });
});

describe('beginAssistantTurn', () => {
  it('asks the database once, with the shop, the provider and the limit', async () => {
    const db = fakeDb({}, () => ({ data: { found: true, assistant_enabled: true, vertical: 'mens_tailoring', opted_in: true, message_count: 3 }, error: null }));
    const turn = await beginAssistantTurn(db, 't1', 'gemini', 200);
    expect(db.rpc).toHaveBeenCalledWith('assistant_begin_turn', { p_tenant_id: 't1', p_provider: 'gemini', p_daily_limit: 200 });
    expect(turn).toEqual({ found: true, assistantEnabled: true, vertical: 'mens_tailoring', optedIn: true, messageCount: 3, dailyLimit: 200 });
  });

  it('the shop\'s own limit, as the database decided it (seen-assistant-admin-task.md, phase 1 item 9)', async () => {
    const db = fakeDb({}, () => ({ data: { found: true, opted_in: true, message_count: 6, daily_limit: 5 }, error: null }));
    expect((await beginAssistantTurn(db, 't1', 'gemini', 200)).dailyLimit).toBe(5);
  });

  it('throws when the database refuses, so the route answers as before', async () => {
    const db = fakeDb({}, () => ({ data: null, error: { message: 'boom' } }));
    await expect(beginAssistantTurn(db, 't1', 'gemini', 200)).rejects.toThrow('boom');
  });
});
