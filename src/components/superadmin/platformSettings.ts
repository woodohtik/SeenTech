import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';

/**
 * What the platform's layout needs from saas_settings about the signed-in
 * account, in one request (seen-superadmin-audit-2026-12-10-task.md, phases 2
 * and 4): whether it still has a temporary password, and the day from which
 * two-step verification is required (mfa_required_from, set by
 * 20270224000000_superadmin_audit_fixes.sql). It was two requests before.
 */
export interface OwnPlatformSettings {
  mustChangePassword: boolean;
  mfaRequiredFrom: Date | null;
}

type Row = { key: string; value: unknown };

export function parseOwnSettings(rows: Row[], uid: string | undefined): OwnPlatformSettings {
  const temp = rows.find((r) => r.key === 'temp_passwords')?.value;
  const from = rows.find((r) => r.key === 'mfa_required_from')?.value;
  const date = typeof from === 'string' ? new Date(from) : null;
  return {
    mustChangePassword: !!uid && !!temp && typeof temp === 'object' && (temp as Record<string, unknown>)[uid] === true,
    mfaRequiredFrom: date && !Number.isNaN(date.getTime()) ? date : null,
  };
}

export function useOwnPlatformSettings(uid: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'own-settings', uid ?? ''],
    enabled: !!uid,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<OwnPlatformSettings> => {
      const { data, error } = await supabase.from('saas_settings').select('key, value').in('key', ['temp_passwords', 'mfa_required_from']);
      if (error) throw error;
      return parseOwnSettings((data ?? []) as Row[], uid);
    },
  });
}

export type MfaGate = 'ok' | 'banner' | 'required';

/** hasMfa null = not read yet. Without 2FA: a banner, then required from the date. */
export function mfaGateState({ hasMfa, requiredFrom, now }: { hasMfa: boolean | null; requiredFrom: Date | null; now: Date }): MfaGate {
  if (hasMfa !== false) return 'ok';
  return requiredFrom && now.getTime() >= requiredFrom.getTime() ? 'required' : 'banner';
}
