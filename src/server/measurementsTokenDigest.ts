import { createHash } from 'node:crypto';

// S-33 (audit 2026-11-22): the customers row keeps a digest of the link,
// not the link -- the same digest as public.measurements_token_digest().
export function measurementsTokenDigest(token: string): string {
  const hex = createHash('sha256').update(token.toLowerCase()).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
