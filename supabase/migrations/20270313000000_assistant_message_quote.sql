-- seen-salem-chat-round2-task.md, phase 3: replying to a message in Salem's chat. The question keeps the
-- message it replied to -- who said it and its first 300 characters -- so a reopened conversation shows
-- the quote in the bubble. The question's own text and the conversation's title never include it.
-- Undo: supabase/rollbacks/20270313_assistant_message_quote.down.sql
ALTER TABLE public.assistant_messages ADD COLUMN IF NOT EXISTS quote jsonb;

ALTER TABLE public.assistant_messages DROP CONSTRAINT IF EXISTS assistant_messages_quote_check;
ALTER TABLE public.assistant_messages ADD CONSTRAINT assistant_messages_quote_check CHECK (
  quote IS NULL OR (
    jsonb_typeof(quote) = 'object'
    AND quote->>'role' IN ('user', 'assistant')
    AND jsonb_typeof(quote->'text') = 'string'
    AND char_length(quote->>'text') <= 300
  )
);

COMMENT ON COLUMN public.assistant_messages.quote IS
  'The message a question replied to: {role: user|assistant, text: up to 300 characters}. Null when it replied to nothing.';
