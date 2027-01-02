import { SITE_ORIGIN } from '../../../scripts/blog/siteOrigin.ts';

/**
 * Moyasar's settings (seen-moyasar-payments-task.md, phase 1), read when asked and never logged.
 * Without them, or with a key that is not the mode's, online payment is off: the shop's button is not
 * shown, the platform admin reads what is missing, and the bank transfer works as before.
 */
export type MoyasarMode = 'test' | 'live';
export type MoyasarConfig = { secretKey: string; webhookSecret: string; mode: MoyasarMode; apiUrl: string; origin: string };
export type MoyasarStatus = { ready: true; config: MoyasarConfig } | { ready: false; mode: MoyasarMode | null; missing: string[] };

type Env = Record<string, string | undefined>;
const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;

/** Where Moyasar sends the shop and its calls back to. Never from the request's Host header. */
export function appOrigin(env: Env = process.env): string {
  if (env.VERCEL_ENV === 'production') return SITE_ORIGIN;
  const set = (env.APP_URL || '').trim().replace(/\/+$/, '');
  if (/^https:\/\/[A-Za-z0-9.-]+$/.test(set) || LOCAL.test(set)) return set;
  return env.VERCEL ? 'https://staging.seentech.io' : 'http://localhost:3000';
}

export function moyasarStatus(env: Env = process.env): MoyasarStatus {
  const secretKey = (env.MOYASAR_SECRET_KEY || '').trim();
  const webhookSecret = (env.MOYASAR_WEBHOOK_SECRET || '').trim();
  const rawMode = (env.MOYASAR_MODE || '').trim();
  const mode = rawMode === 'test' || rawMode === 'live' ? rawMode : null;
  const missing: string[] = [];
  if (!secretKey) missing.push('MOYASAR_SECRET_KEY');
  if (!webhookSecret) missing.push('MOYASAR_WEBHOOK_SECRET');
  if (!mode) missing.push('MOYASAR_MODE');
  // A live key on staging would take real money, a test key in production would give years for nothing.
  if (secretKey && mode && !secretKey.startsWith(`sk_${mode}_`)) missing.push('MOYASAR_SECRET_KEY ≠ MOYASAR_MODE');
  if (mode === 'test' && env.VERCEL_ENV === 'production') missing.push('MOYASAR_MODE=live');
  if (mode === 'live' && env.VERCEL_ENV !== 'production') missing.push('MOYASAR_MODE=test');
  if (missing.length || !mode) return { ready: false, mode, missing };
  // The golden path's stand-in for Moyasar: this machine only, and only with a test key.
  const stand = (env.MOYASAR_API_URL || '').trim().replace(/\/+$/, '');
  const apiUrl = mode === 'test' && !env.VERCEL && LOCAL.test(stand) ? stand : 'https://api.moyasar.com';
  return { ready: true, config: { secretKey, webhookSecret, mode, apiUrl, origin: appOrigin(env) } };
}
