// seen-assistant-speed-task.md, phase 2: what every assistant turn reads
// before the model, kept for 60 seconds in this function's memory, and the
// start of the turn in one database call (assistant_begin_turn).
//
// - The platform's assistant settings.
// - The provider keys, decrypted. They stay in this memory only: never
//   logged, never sent anywhere but to the provider.
// - A shop activity's name and stages, per activity.
//
// Saving the assistant settings or a provider key clears all of it at once
// (clearAssistantTurnCache). Another running copy of the server keeps its
// own until the 60 seconds pass.
import { decryptApiKey } from './assistantCrypto.ts';
import { PROVIDERS } from './aiProviderRegistry.ts';
import { candidateProviderKeys } from './assistantReadiness.ts';
import { createTtlCache } from './ttlCache.ts';
import { logger } from './logger.ts';
import { taughtAnswersBlock } from './assistantUnanswered.ts';

export const ASSISTANT_CACHE_MS = 60_000;

type Db = { from: (table: string) => any; rpc: (name: string, args: Record<string, unknown>) => any };

export interface ProviderCandidate { providerKey: string; modelName: string; apiKey: string }

const settingsCache = createTtlCache<any>(ASSISTANT_CACHE_MS);
const candidatesCache = createTtlCache<ProviderCandidate[]>(ASSISTANT_CACHE_MS);
const verticalCache = createTtlCache<{ nameAr: string | undefined; stages: any[]; capabilities: any }>(ASSISTANT_CACHE_MS);

export function clearAssistantTurnCache(): void {
  settingsCache.clear();
  candidatesCache.clear();
  verticalCache.clear();
}

/** The platform's assistant settings, or null when they cannot be read (the route answers 500). */
export async function loadAssistantSettings(db: Db): Promise<any | null> {
  try {
    return await settingsCache.get('global', async () => {
      // seen-assistant-admin-task.md, phase 4: the taught answers come with the settings, so a new one works within
      // the minute (at once here: saving clears this). They cannot stop a turn: unread, Salem answers without them.
      const [{ data, error }, answers] = await Promise.all([
        db.from('assistant_settings').select('*').eq('id', 'global').maybeSingle(),
        Promise.resolve(db.from('assistant_answers').select('question, answer').order('created_at')).catch((err: unknown) => ({ data: null, error: err })),
      ]);
      if (error || !data) throw new Error('assistant_settings unavailable');
      if (!answers || answers.error) logger.warn({ err: answers?.error }, '[assistant] the taught answers were not read');
      return { ...data, taught_answers: taughtAnswersBlock(answers?.data) };
    });
  } catch {
    return null;
  }
}

/** The providers to try, in order, each with its key decrypted. Same rules as before: configured rows only. */
export function loadProviderCandidates(db: Db, settings: any): Promise<ProviderCandidate[]> {
  const keys = candidateProviderKeys(settings);
  const cacheKey = JSON.stringify([keys, settings.active_provider, settings.active_model]);
  return candidatesCache.get(cacheKey, async () => {
    const { data: credRows } = await db
      .from('assistant_provider_credentials')
      .select('provider_key, api_key_encrypted, is_configured')
      .in('provider_key', keys);
    const credByKey = new Map((credRows || []).map((r: any) => [r.provider_key, r]));
    const candidates: ProviderCandidate[] = [];
    for (const key of keys) {
      const cred: any = credByKey.get(key);
      if (!cred || !cred.is_configured || !cred.api_key_encrypted) continue;
      let apiKey: string;
      try { apiKey = decryptApiKey(cred.api_key_encrypted); } catch { continue; }
      const modelName = key === settings.active_provider
        ? settings.active_model
        : (PROVIDERS[key]?.defaultModels?.[0] || settings.active_model);
      candidates.push({ providerKey: key, modelName, apiKey });
    }
    return candidates;
  });
}

/** A shop activity's Arabic name and its workflow stages. */
export function loadVerticalContext(db: Db, vertical: string): Promise<{ nameAr: string | undefined; stages: any[]; capabilities: any }> {
  return verticalCache.get(vertical, async () => {
    const [{ data: verticalRow }, { data: stageRows }] = await Promise.all([
      db.from('verticals').select('name_ar, capabilities').eq('key', vertical).maybeSingle(),
      db.from('vertical_workflow_stages').select('stage_key, label_ar, phase, sort').eq('vertical_key', vertical).order('sort'),
    ]);
    return { nameAr: (verticalRow as any)?.name_ar, stages: (stageRows || []) as any[], capabilities: (verticalRow as any)?.capabilities ?? null };
  });
}

export interface AssistantTurnStart {
  found: boolean;
  assistantEnabled: boolean | null;
  vertical: string | null;
  optedIn: boolean;
  messageCount: number | null;
  /** The shop's own limit, or the platform's (seen-assistant-admin-task.md, phase 1 item 9). 0: no limit. */
  dailyLimit: number;
}

/**
 * The shop's switch and activity, the owner's consent for this provider, and
 * the day's count raised by one (when the shop is on and consented, with or
 * without a limit), and the limit that applies -- one call. Throws when the
 * database refuses.
 */
export async function beginAssistantTurn(db: Db, tenantId: string, provider: string, dailyLimit: number): Promise<AssistantTurnStart> {
  const { data, error } = await db.rpc('assistant_begin_turn', { p_tenant_id: tenantId, p_provider: provider, p_daily_limit: dailyLimit });
  if (error) throw new Error(error.message);
  return {
    found: Boolean(data?.found),
    assistantEnabled: data?.assistant_enabled ?? null,
    vertical: data?.vertical ?? null,
    optedIn: data?.opted_in === true,
    messageCount: typeof data?.message_count === 'number' ? data.message_count : null,
    dailyLimit: typeof data?.daily_limit === 'number' ? data.daily_limit : dailyLimit,
  };
}

// Phase 2 item 5: the libraries a turn needs are loaded by the first turn and
// kept. 'ai' is ESM-only, so it stays a dynamic import (see assistantTools.ts).
let aiModule: Promise<typeof import('ai')> | null = null;
let toolsModule: Promise<typeof import('./assistantTools.ts')> | null = null;
export const loadAi = () => (aiModule ??= import('ai'));
export const loadAssistantTools = () => (toolsModule ??= import('./assistantTools.ts'));

/**
 * Moved unchanged from routes/assistant.ts (phase 3, size cap): when a
 * provider fails and the reply moves to the next one, the platform admin's
 * security log says so.
 */
export function logProviderFallback(db: Db, user: { uid?: string; email?: string } | undefined, tenantId: string) {
  return async (failedProviderKey: string, reason: string, nextProviderKey: string | null) => {
    try {
      await db.from('saas_security_logs').insert({
        user_id: user?.uid,
        user_email: user?.email,
        action: 'assistant_provider_auto_fallback',
        details: nextProviderKey
          ? `[tenant=${tenantId}] فشل المزوّد '${failedProviderKey}' (${reason}) -- تم التبديل تلقائياً إلى '${nextProviderKey}'`
          : `[tenant=${tenantId}] فشل المزوّد '${failedProviderKey}' (${reason}) -- لا يوجد مزوّد احتياطي آخر متاح`,
      });
    } catch (logErr) {
      logger.error({ err: logErr }, '[saas_security_logs] fallback log insert failed');
    }
  };
}
