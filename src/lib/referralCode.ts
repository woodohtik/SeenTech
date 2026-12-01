/**
 * The referral code a visitor arrived with (seen-referral-program-fix-unify-task.md,
 * phase 1). Kept in this browser from the moment the link is opened, so it
 * survives the landing page's buttons (which leave for /login with no
 * ?ref=), Google sign-up (which rewrites the URL) and browsing the blog or
 * prices first. The first code wins for 30 days; cleared once recorded.
 *
 * A shop's code is S and a partner's P, then 6 upper-case hex characters
 * (ensure_referral_code.sql, ensure_partner_referral_code.sql -- every
 * generator in the migrations has the same shape). Storage may be missing
 * (a private window): every read and write is guarded, and the page works
 * without it.
 */
export const REFERRAL_STORAGE_KEY = 'seen.referral.pending';
export const REFERRAL_MAX_AGE_DAYS = 30;
const MAX_AGE_MS = REFERRAL_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
const CODE_RE = /^[SP][0-9A-F]{6}$/;
// Storage refused (a private window): the code lives for this page at least.
let memory: { code: string; at: number } | null = null;

export function normalizeReferralCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return CODE_RE.test(code) ? code : null;
}

function fresh(v: { code: string; at: number } | null) {
  return v && Date.now() - v.at <= MAX_AGE_MS ? v : null;
}

function readStored(): { code: string; at: number } | null {
  try {
    const raw = localStorage.getItem(REFERRAL_STORAGE_KEY);
    if (!raw) return fresh(memory);
    const v = JSON.parse(raw) as { code?: unknown; at?: unknown };
    const code = normalizeReferralCode(v?.code);
    const at = Number(v?.at);
    if (!code || !Number.isFinite(at) || Date.now() - at > MAX_AGE_MS) return null;
    return { code, at };
  } catch {
    return fresh(memory);
  }
}

/** Keeps ?ref= from `search` (default: this page's) unless a live code is already kept. Returns the code in force. */
export function captureReferralCode(search: string = typeof window !== 'undefined' ? window.location.search : ''): string | null {
  const kept = readStored();
  if (kept) return kept.code;
  let code: string | null = null;
  try { code = normalizeReferralCode(new URLSearchParams(search).get('ref')); } catch { code = null; }
  if (!code) return null;
  memory = { code, at: Date.now() };
  try { localStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify(memory)); } catch { /* no storage: this page keeps it */ }
  return code;
}

/** The kept code if it is under 30 days old. */
export function getPendingReferralCode(): string | null {
  return readStored()?.code ?? null;
}

export function clearPendingReferralCode(): void {
  memory = null;
  try { localStorage.removeItem(REFERRAL_STORAGE_KEY); } catch { /* nothing to clear */ }
}
