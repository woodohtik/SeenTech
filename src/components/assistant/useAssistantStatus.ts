import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';

export async function getAuthHeader(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export interface AssistantStatus {
  isEnabled: boolean;
  /** Messages left today; null when there is no daily limit or it is unknown. */
  remaining: number | null;
  dailyLimit: number | null;
  /** The shop's owner has turned the assistant on, for the provider that is active now (decision 15). */
  optedIn: boolean;
  /** The person asking is that owner: the only one who may turn it on or off. */
  canOptIn: boolean;
  /** The company the questions go to, as the notice names it; null when it is not one the policy names. */
  provider: string | null;
}

const OFF: AssistantStatus = { isEnabled: false, remaining: null, dailyLimit: null, optedIn: false, canOptIn: false, provider: null };

/** Reads /api/assistant-settings/status once; null when it cannot be read. */
export async function fetchAssistantStatus(): Promise<AssistantStatus | null> {
  const authHeader = await getAuthHeader();
  if (!authHeader.Authorization) return null;
  const res = await fetch('/api/assistant-settings/status', { headers: authHeader });
  if (!res.ok) return null;
  const data = await res.json();
  return {
    isEnabled: Boolean(data.isEnabled),
    remaining: typeof data.remaining === 'number' ? data.remaining : null,
    dailyLimit: typeof data.dailyLimit === 'number' ? data.dailyLimit : null,
    optedIn: data.optedIn === true,
    canOptIn: data.canOptIn === true,
    provider: typeof data.provider === 'string' && data.provider ? data.provider : null,
  };
}

/** The shop's owner turns the assistant on or off (set_assistant_opt_in: the owner only, recorded with the time). */
export async function setAssistantOptIn(on: boolean): Promise<boolean> {
  const { error } = await supabase.rpc('set_assistant_opt_in', { p_on: on });
  return !error;
}

/**
 * Who sees the assistant's button: everyone in a shop whose owner has turned it
 * on, and the owner of a shop that has not -- pressing it shows the owner the
 * notice. Staff of a shop that has not turned it on see nothing.
 */
export function showsAssistantLauncher(status: Pick<AssistantStatus, 'isEnabled' | 'optedIn' | 'canOptIn'>): boolean {
  return status.isEnabled && (status.optedIn || status.canOptIn);
}

/**
 * Whether the assistant is switched on for this shop, and how many messages
 * are left today (/api/assistant-settings/status). `refresh` re-reads it,
 * after each reply and whenever the panel opens.
 */
export function useAssistantStatus(tenantId: string | null | undefined): AssistantStatus & { refresh: () => void } {
  const [status, setStatus] = useState<AssistantStatus>(OFF);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!tenantId) return;
      try {
        const next = await fetchAssistantStatus();
        if (next && !cancelled) setStatus(next);
      } catch {
        // fail silently — no assistant button is a safe default, and a
        // failed refresh keeps the last known counts
      }
    })();
    return () => { cancelled = true; };
  }, [tenantId, tick]);

  return { ...status, refresh };
}
