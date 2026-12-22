-- Undo 20270308000100_verticals_signup_read.sql. Run the previous app build first: with this undone,
-- the sign-up screen's «نشاط محلك» shows no activities and every new shop starts on the default.
DROP POLICY IF EXISTS verticals_signup_read ON public.verticals;
