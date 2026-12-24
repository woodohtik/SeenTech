-- Undo 20270313000000_assistant_message_quote.sql (seen-salem-chat-round2-task.md, phase 3). The quotes kept
-- on past questions go with the column; the questions themselves stay as they were.
ALTER TABLE public.assistant_messages DROP CONSTRAINT IF EXISTS assistant_messages_quote_check;
ALTER TABLE public.assistant_messages DROP COLUMN IF EXISTS quote;
