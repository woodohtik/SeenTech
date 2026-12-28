// The reply and conversation ids, moved out of useAssistantChat.ts unchanged
// (seen-assistant-speed-task.md, phase 0, to keep that file under its size cap).

/** A random id for a reply; the server accepts 8-64 letters, digits, - and _. */
export function newReplyId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // randomUUID needs a secure context; fall through
  }
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

/** A version-4 UUID for a new conversation (the server only accepts UUIDs). */
export function newConversationId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // randomUUID needs a secure context; fall through
  }
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const variant = '89ab'[Math.floor(Math.random() * 4)];
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${variant}${hex(3)}-${hex(12)}`;
}

/** Where the open conversation is kept in sessionStorage (moved from useAssistantChat.ts): per chatScope. */
export function chatStorageKey(scope: string): string {
  return `seen_ai_chat_${scope}`;
}

/**
 * Whose chat the tab keeps: the shop's, and in it the employee at the device -- after a PIN switch the next
 * one does not see the last one's conversation or Salem's messages to them (seen-salem-employee-task.md,
 * phase 4, founder question 3). null until the shop is known.
 */
export function chatScope(tenantId: string | null | undefined, staffId: string | null | undefined): string | null {
  if (!tenantId) return null;
  return staffId ? `${tenantId}_${staffId}` : tenantId;
}
