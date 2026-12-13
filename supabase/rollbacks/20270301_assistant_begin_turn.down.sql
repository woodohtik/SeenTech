-- Undo 20270301000000_assistant_begin_turn.sql. Run the previous app build
-- first (it does not call this function); nothing else depends on it.
DROP FUNCTION IF EXISTS public.assistant_begin_turn(text, text, integer);
