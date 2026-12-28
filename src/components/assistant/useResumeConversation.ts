import { useEffect, useRef } from 'react';
import type { ConversationSummary } from './types';

/**
 * One conversation that goes on (seen-salem-employee-task.md, phase 2, founder question 8): «محادثة جديدة» and
 * «المحادثات السابقة» are gone, so opening the chat in a tab that has nothing carries on with this person's
 * newest conversation (the server keeps each message 30 days). Once per page, when the chat first opens; a
 * question typed while the list loads wins, and a failure leaves the empty chat as it is.
 */
export function useResumeConversation({ open, empty, list, openConversation }: {
  open: boolean;
  /** Nothing in this tab yet (no messages kept from before a reload). */
  empty: boolean;
  list: () => Promise<ConversationSummary[]>;
  openConversation: (id: string) => Promise<void>;
}): void {
  const tried = useRef(false);
  const emptyNow = useRef(empty);
  emptyNow.current = empty;

  useEffect(() => {
    if (!open || tried.current) return;
    tried.current = true;
    if (!empty) return;
    let cancelled = false;
    list()
      .then((all) => {
        const newest = all[0];
        if (!cancelled && newest && emptyNow.current) return openConversation(newest.id);
        return undefined;
      })
      .catch(() => { /* the empty chat stays */ });
    return () => { cancelled = true; };
  }, [open, empty, list, openConversation]);
}
