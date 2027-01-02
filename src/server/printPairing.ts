/**
 * The pairing code's rules (print agent fix, 1 January 2027).
 *
 * A code pairs once and lives ten minutes. A station whose code is used or
 * expired gets a new one the next time its agent says hello -- also when it is
 * paired already: another browser, a cleared one or a tablet of the same shop
 * needs a code too (it used to be sent null for ever). Such a code pairs only
 * with the shop the station belongs to; moving it to another shop is done by
 * unpairing it first, or by the agent's --reset.
 */
import crypto from 'crypto';

export const PAIR_CODE_TTL_MS = 10 * 60 * 1000;

/** Six characters with no look-alikes (no 0/O, no 1/I/L). */
const PAIR_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const randomPairCode = (): string => {
  let code = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) code += PAIR_ALPHABET[bytes[i] % PAIR_ALPHABET.length];
  return code;
};

interface PairFields {
  pair_code: string | null;
  pair_code_expires_at: string | null;
  tenant_id: string | null;
}

/** S-22: a code with no expiry counts as expired. */
const live = (s: PairFields, now: number): boolean =>
  !!s.pair_code && !!s.pair_code_expires_at && new Date(s.pair_code_expires_at).getTime() > now;

/** The code a returning station shows: its live one, or a new one. */
export function pairCodeForHello(s: PairFields, now = Date.now()): { pair_code: string; pair_code_expires_at: string } {
  if (live(s, now)) return { pair_code: s.pair_code!, pair_code_expires_at: s.pair_code_expires_at! };
  return { pair_code: randomPairCode(), pair_code_expires_at: new Date(now + PAIR_CODE_TTL_MS).toISOString() };
}

/** May this shop pair with the station by its code now? */
export const canPair = (s: PairFields | null, tenantId: string | null, now = Date.now()): boolean =>
  !!s && live(s, now) && (!s.tenant_id || s.tenant_id === tenantId);
