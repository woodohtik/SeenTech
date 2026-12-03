import { describe, expect, it, vi } from 'vitest';

// seen-live-audit-round5-2026-12-03-task.md, N1: the debt hint read
// «كل مديونية العميل: 200.00 ریال» -- getCurrencySymbol() gave «﷼», the
// Iranian rial sign. Plain text says the reader's word now.
vi.mock('i18next', () => ({ default: { isInitialized: true, t: (k: string) => (k === 'common.currency_word' ? 'SAR' : k) } }));
import { getCurrencySymbol } from './utils';

describe('getCurrencySymbol', () => {
  it('is the reader\'s word, never the Iranian rial sign', () => {
    expect(getCurrencySymbol()).toBe('SAR');
    expect(getCurrencySymbol()).not.toContain('﷼');
  });
});
