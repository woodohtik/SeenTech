-- Rollback of 20270125000005_quotes.sql.
DROP FUNCTION IF EXISTS public.convert_quote_to_order(uuid, uuid, numeric);
DROP FUNCTION IF EXISTS public.quote_public_respond(uuid, text, text, text, text);
DROP FUNCTION IF EXISTS public.quote_public_view(uuid);
DROP TABLE IF EXISTS public.quote_lines;
DROP TABLE IF EXISTS public.quotes;
DROP FUNCTION IF EXISTS public.app_quotes_before_insert();
