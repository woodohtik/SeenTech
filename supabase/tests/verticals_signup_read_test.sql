-- The sign-up screen asks for «نشاط محلك» before there is a session (seen-trial-skip-setup-task.md):
-- a visitor reads the active activities, and only reads them.
BEGIN;
SELECT plan(4);

SET LOCAL ROLE anon;

SELECT ok(
  (SELECT count(*) FROM public.verticals WHERE is_active) > 0,
  'a visitor with no session sees the active activities'
);

SELECT is(
  (SELECT count(*) FROM public.verticals WHERE NOT is_active),
  0::bigint,
  'a visitor sees no inactive activity'
);

SELECT throws_ok(
  $$INSERT INTO public.verticals (key, name_ar, name_en, is_active, sort) VALUES ('zz_test', 'x', 'x', true, 999)$$,
  NULL,
  'a visitor adds no activity'
);

UPDATE public.verticals SET name_ar = 'changed' WHERE key = 'mens_tailoring';
RESET ROLE;

SELECT isnt(
  (SELECT name_ar FROM public.verticals WHERE key = 'mens_tailoring'),
  'changed',
  'a visitor changes no activity'
);

SELECT * FROM finish();
ROLLBACK;
