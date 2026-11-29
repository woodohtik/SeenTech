import { describe, expect, it } from 'vitest';
import { agentNeedsUpdate } from './printAgentVersion';

// seen-vercel-usage-print-agent-task.md, phase 2: the cashier is told to
// update a print agent that cannot ask Supabase directly (before 3.0.0).
describe('agentNeedsUpdate', () => {
  it('2.2.0 and older: yes', () => { expect(agentNeedsUpdate('2.2.0')).toBe(true); expect(agentNeedsUpdate('1')).toBe(true); });
  it('3.0.0 and newer: no', () => { expect(agentNeedsUpdate('3.0.0')).toBe(false); expect(agentNeedsUpdate('3.1')).toBe(false); });
  it('unknown: no banner (never a false alarm)', () => { expect(agentNeedsUpdate('')).toBe(false); expect(agentNeedsUpdate(undefined)).toBe(false); });
});
