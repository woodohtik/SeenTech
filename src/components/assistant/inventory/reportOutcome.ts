/**
 * Tells the server what happened to a Salem draft card, for the tool-call log (founder question 12).
 * A failure here never touches the card: the save already happened in the employee's session.
 */
import { getAuthHeader } from '../useAssistantStatus';

export function reportCardOutcome(body: { tool: 'draftInventoryItem' | 'draftInventoryImport'; status: 'saved' | 'cancelled'; itemId?: string; count?: number; failed?: number }) {
  void (async () => {
    try {
      await fetch('/api/assistant/card-outcome', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeader()) },
        body: JSON.stringify(body),
      });
    } catch (err) {
      console.error('SeenAI card outcome log failed:', err);
    }
  })();
}
