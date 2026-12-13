import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canOwnerOptIn, isOptedIn, providerCompany, readOptIn } from './assistantOptIn';
import { candidateProviderKeys, hasReadyProvider } from './assistantReadiness';

// seen-legal-final-decisions-2026-12-07.md, phase 2 item 1 (decision 15).
describe('the assistant is locked until the shop\'s owner turns it on', () => {
  it('no record: locked', () => {
    expect(isOptedIn(null, 'openai')).toBe(false);
    expect(isOptedIn(undefined, 'openai')).toBe(false);
  });

  it('the last record says on, for the provider that is active now: open', () => {
    expect(isOptedIn({ enabled: true, provider: 'openai' }, 'openai')).toBe(true);
  });

  it('turned off, or on for another provider than the active one: locked', () => {
    expect(isOptedIn({ enabled: false, provider: 'openai' }, 'openai')).toBe(false);
    // The notice named one company: a change of provider asks the owner again.
    expect(isOptedIn({ enabled: true, provider: 'openai' }, 'anthropic')).toBe(false);
    expect(isOptedIn({ enabled: true, provider: 'openai' }, null)).toBe(false);
  });

  it('reads the shop\'s last line only', async () => {
    const calls: string[] = [];
    const fake = (row: unknown) => ({
      from: (table: string) => {
        calls.push(table);
        const q: any = {};
        for (const m of ['select', 'eq', 'order', 'limit']) q[m] = (...a: unknown[]) => { calls.push(`${m}:${a.join(',')}`); return q; };
        q.maybeSingle = async () => ({ data: row, error: null });
        return q;
      },
    });
    expect(await readOptIn(fake({ enabled: true, provider: 'groq' }), 't1', 'groq')).toBe(true);
    expect(calls).toContain('eq:tenant_id,t1');
    expect(calls).toContain('limit:1');
    expect(await readOptIn(fake(null), 't1', 'groq')).toBe(false);
  });

  it('a failed read is locked, never open', async () => {
    const failing = { from: () => { const q: any = {}; for (const m of ['select', 'eq', 'order', 'limit']) q[m] = () => q; q.maybeSingle = async () => ({ data: null, error: { message: 'x' } }); return q; } };
    expect(await readOptIn(failing, 't1', 'openai')).toBe(false);
  });

  it('only the owner may turn it on -- not an employee who unlocked the device of the owner by PIN', () => {
    expect(canOwnerOptIn({ ownerUid: 'o', uid: 'o' })).toBe(true);
    expect(canOwnerOptIn({ ownerUid: 'o', uid: 'c' })).toBe(false);
    expect(canOwnerOptIn({ ownerUid: null, uid: undefined })).toBe(false);
    // A PIN session on the owner's device: the cashier's is refused, the owner's own is not.
    expect(canOwnerOptIn({ ownerUid: 'o', uid: 'o', deviceStaffId: 's-owner', staffId: 's-cashier' })).toBe(false);
    expect(canOwnerOptIn({ ownerUid: 'o', uid: 'o', deviceStaffId: 's-owner', staffId: 's-owner' })).toBe(true);
  });

  it('the notice names the company behind each provider the registry offers', () => {
    expect(providerCompany('openai')).toBe('OpenAI');
    expect(providerCompany('anthropic')).toBe('Anthropic');
    expect(providerCompany('gemini')).toBe('Google');
    expect(providerCompany('groq')).toBe('Groq');
    expect(providerCompany('something-new')).toBeNull();
  });
});

describe('one provider at a time', () => {
  const settings = { active_provider: 'openai', fallback_order: ['groq', 'gemini'] };

  it('a question goes to the active provider only, never on to another one', () => {
    expect(candidateProviderKeys(settings)).toEqual(['openai']);
  });

  it('a key saved for another provider does not make the assistant ready', () => {
    expect(hasReadyProvider(settings, [{ provider_key: 'groq', is_configured: true, api_key_encrypted: 'x' }])).toBe(false);
    expect(hasReadyProvider(settings, [{ provider_key: 'openai', is_configured: true, api_key_encrypted: 'x' }])).toBe(true);
  });

  it('the chat route refuses a shop that is not turned on, before it reads the question', () => {
    const route = readFileSync(path.resolve(__dirname, 'routes/assistant.ts'), 'utf8');
    const chat = route.slice(route.indexOf('app.post("/api/chat"'));
    const refusal = chat.indexOf("'assistant_opt_in_required'");
    expect(refusal).toBeGreaterThan(0);
    expect(refusal).toBeLessThan(chat.indexOf('req.body'));
    // seen-assistant-speed-task.md, phase 2: the day's count is now raised
    // inside assistant_begin_turn, only for a shop turned on for this
    // provider (supabase/tests/assistant_begin_turn_test.sql); the route no
    // longer counts on its own.
    expect(chat.indexOf('beginAssistantTurn(')).toBeGreaterThan(0);
    expect(chat.indexOf('beginAssistantTurn(')).toBeLessThan(refusal);
    expect(chat.indexOf('increment_assistant_usage')).toBe(-1);
  });
});
