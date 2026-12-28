export interface ToolResult {
  name: string;
  result: any;
  /** Arrived in this page (not reopened from history): only then can a Salem draft card still save. */
  live?: boolean;
  /** What the employee did with a Salem draft card (seen-salem-actions-inventory-task.md, phase 3). */
  outcome?: CardOutcome;
}

/** A draft card's end: saved or cancelled, and the line Salem reads about it on the next question. */
export interface CardOutcome {
  status: 'saved' | 'cancelled';
  note: string;
  count?: number;
  failures?: Array<{ rowNumber: number; name: string; reason: string }>;
  /** Pressed in the chat (seen-salem-chat-buttons-task.md): the press and Salem's answer are messages, so Salem reads those, not the note too. */
  inChat?: boolean;
}

/** Which draft: the reply that holds it and the tool's place in it. */
export interface CardRef { messageId: string; toolIndex: number }

/**
 * A message the chat wrote itself (seen-salem-chat-buttons-task.md, phase 3): the button you pressed, as your
 * words, and Salem's answer once the save is done. No request is sent for them and no message is counted; they
 * go with the next question once, as history.
 */
export interface LocalMeta {
  card: CardRef;
  /** «يكتب…» while the save runs. */
  pending?: boolean;
  /** The save failed: the draft waits for a yes again, from this message. */
  retry?: boolean;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  toolResults?: ToolResult[];
  /** Tools that failed while this reply was being written (the stream's tool-error parts). */
  toolErrors?: string[];
  /** When the question was sent, or the reply finished: the bubble's time. Absent while a reply streams. */
  at?: number;
  /** The reply's own id, for rating it. Absent on replies kept from before ratings existed. */
  id?: string;
  /** How the person rated this reply, once they have. */
  rating?: 'up' | 'down';
  /** Set once a "not useful" comment was sent or skipped, so the box closes. */
  ratingClosed?: boolean;
  /** A spreadsheet the employee attached: the bubble shows it; `content` is its summary for Salem. */
  attachment?: { name: string; size: number };
  /** Your photo for the item being added, as a small picture (seen-salem-employee-task.md, phase 2). */
  photo?: string;
  /** The page's own message (your photo, Salem's ready line about it): never sent to the AI. */
  aside?: boolean;
  /** Yours only: the message you replied to (seen-salem-chat-round2-task.md, item 3), at most 300 characters. */
  quote?: { role: 'user' | 'assistant'; text: string };
  local?: LocalMeta;
  /** Salem wrote it on his own (seen-salem-employee-task.md, phase 4): the ids of its messages, one per bubble. */
  nudges?: string[];
}

/**
 * A line from the system, not from the assistant: why a reply did not arrive
 * and what to do about it.
 */
export interface ChatNotice {
  kind: 'error' | 'timeout' | 'cancelled' | 'disabled' | 'limit' | 'not_configured';
  message: string;
  canRetry: boolean;
}

/** What the assistant is doing right now; `tool` is null before the first tool is called. */
export interface ChatProgress {
  tool: string | null;
}

/** Moved unchanged from useAssistantChat.ts (seen-assistant-speed-task.md, phase 5, size cap). */
export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
  /** The last message (seen-salem-chat-round2-task.md, phase 4): 120 characters, no Markdown; `tool` when it is only data. */
  lastMessage?: { role: 'user' | 'assistant'; text: string; tool?: string };
}
