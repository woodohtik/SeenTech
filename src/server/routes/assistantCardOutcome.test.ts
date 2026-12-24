import { describe, expect, it } from 'vitest';
import { cardOutcomeLog } from './assistantCardOutcome';

// seen-salem-actions-inventory-task.md, founder question 12: every draft and every save goes through
// logToolCall. The draft is logged by the tool; the save (in the browser, with the employee's session) is
// reported here and logged the same way. Nothing else is written.
const user = { uid: 'u1', role: 'cashier', tenantId: 't1', staffId: 's1' };

describe('cardOutcomeLog', () => {
  it('a saved item or import becomes a tool-call row for this shop and person', () => {
    expect(cardOutcomeLog({ tool: 'draftInventoryItem', status: 'saved', itemId: 'i1' }, user)).toEqual({
      ctx: { tenantId: 't1', userId: 'u1', userRole: 'cashier', staffId: 's1' },
      name: 'saveInventoryItem',
      params: { status: 'saved', itemId: 'i1' },
    });
    expect(cardOutcomeLog({ tool: 'draftInventoryImport', status: 'saved', count: 27, failed: 1 }, user)!.params).toEqual({ status: 'saved', count: 27, failed: 1 });
    expect(cardOutcomeLog({ tool: 'draftInventoryImport', status: 'cancelled' }, user)!.name).toBe('saveInventoryImport');
  });

  it('anything else is refused (no shop, another tool, another status, odd values)', () => {
    expect(cardOutcomeLog({ tool: 'draftInventoryItem', status: 'saved' }, { ...user, tenantId: undefined })).toBeNull();
    expect(cardOutcomeLog({ tool: 'getSalesSummary', status: 'saved' }, user)).toBeNull();
    expect(cardOutcomeLog({ tool: 'draftInventoryItem', status: 'deleted' }, user)).toBeNull();
    expect(cardOutcomeLog({ tool: 'draftInventoryImport', status: 'saved', count: -1 }, user)).toBeNull();
    expect(cardOutcomeLog({ tool: 'draftInventoryItem', status: 'saved', itemId: 'x'.repeat(80) }, user)).toBeNull();
  });
});
