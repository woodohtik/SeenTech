-- Rollback of 20270312000000_link_legacy_identity.sql (seen-legacy-account-relink-task.md).
-- Drops the function only. Rows it linked stay on the people's new accounts (they are their own);
-- an old users row it renamed keeps its «.old-» email.
DROP FUNCTION IF EXISTS public.link_legacy_identity();
