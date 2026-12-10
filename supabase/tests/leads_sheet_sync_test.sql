-- seen-leads-sheet-crm-task.md, phase 1: what reaches the team's sheet.
--  * leads keeps when a row was last sent (synced_at), why the last send failed
--    (sync_error) and the key the sheet matches on (sheet_row_key = the id).
--  * Any change to a request (its status from /admin/leads, the same phone
--    again) clears synced_at, so the change is sent; the server writing
--    synced_at or sync_error is not a change -- updated_at, which the
--    retention clock reads, stays.
--  * Any delete from leads (the retention sweep or by hand) leaves its id in
--    lead_sync_deletes -- no name, no phone -- which only the server reads.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/leads_sheet_sync_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(20);

SELECT has_column('public', 'leads', 'synced_at', 'leads.synced_at');
SELECT has_column('public', 'leads', 'sync_error', 'leads.sync_error');
SELECT has_column('public', 'leads', 'sheet_row_key', 'leads.sheet_row_key');
SELECT has_table('public', 'lead_sync_deletes', 'the delete log');
SELECT hasnt_column('public', 'lead_sync_deletes', 'name', 'the delete log has no name');
SELECT hasnt_column('public', 'lead_sync_deletes', 'phone', 'and no phone');
SELECT ok(NOT has_table_privilege('anon', 'public.lead_sync_deletes', 'SELECT')
       AND NOT has_table_privilege('anon', 'public.lead_sync_deletes', 'DELETE'), 'anon cannot read or empty the delete log');
SELECT ok(NOT has_table_privilege('authenticated', 'public.lead_sync_deletes', 'SELECT')
       AND NOT has_table_privilege('authenticated', 'public.lead_sync_deletes', 'DELETE')
       AND NOT has_table_privilege('authenticated', 'public.lead_sync_deletes', 'INSERT'), 'nor a signed-in user');
SELECT ok(has_table_privilege('service_role', 'public.lead_sync_deletes', 'SELECT')
       AND has_table_privilege('service_role', 'public.lead_sync_deletes', 'DELETE'), 'the server reads and empties it');

INSERT INTO public.leads (id, name, phone, source, status, created_at, updated_at) VALUES
  ('a9100000-0000-4000-8000-0000000000a1', 'زائر تجربة', '0599980001', 'landing_demo', 'new', now() - interval '2 days', now() - interval '2 days'),
  ('a9100000-0000-4000-8000-0000000000a2', 'زائر قديم',  '0599980002', 'landing_demo', 'new', now() - interval '13 months', now() - interval '13 months');

SELECT is((SELECT sheet_row_key FROM public.leads WHERE id = 'a9100000-0000-4000-8000-0000000000a1'),
  'a9100000-0000-4000-8000-0000000000a1', 'the sheet''s key is the request''s id');
SELECT ok((SELECT synced_at IS NULL FROM public.leads WHERE id = 'a9100000-0000-4000-8000-0000000000a1'), 'a new request is not sent yet');

-- The server records a send: not a change.
UPDATE public.leads SET synced_at = now(), sync_error = NULL WHERE id = 'a9100000-0000-4000-8000-0000000000a1';
SELECT ok((SELECT synced_at IS NOT NULL FROM public.leads WHERE id = 'a9100000-0000-4000-8000-0000000000a1'), 'the send is kept');
SELECT ok((SELECT updated_at < now() - interval '1 day' FROM public.leads WHERE id = 'a9100000-0000-4000-8000-0000000000a1'),
  'and the last-change time (the retention clock) does not move');

-- A failed send: the reason, the row stays unsent, the clock stays.
UPDATE public.leads SET synced_at = NULL, sync_error = 'sheet: timeout' WHERE id = 'a9100000-0000-4000-8000-0000000000a2';
SELECT ok((SELECT updated_at < now() - interval '12 months' FROM public.leads WHERE id = 'a9100000-0000-4000-8000-0000000000a2'),
  'a failed send does not keep a request longer either');

-- The status from /admin/leads: a change, sent again.
UPDATE public.leads SET status = 'contacted' WHERE id = 'a9100000-0000-4000-8000-0000000000a1';
SELECT ok((SELECT synced_at IS NULL FROM public.leads WHERE id = 'a9100000-0000-4000-8000-0000000000a1'), 'a status change is sent again');
SELECT ok((SELECT updated_at > now() - interval '1 minute' FROM public.leads WHERE id = 'a9100000-0000-4000-8000-0000000000a1'), 'and moves the last-change time');

-- The same phone on the same form again (saveLead writes the same values and updated_at): a change.
UPDATE public.leads SET synced_at = now() WHERE id = 'a9100000-0000-4000-8000-0000000000a1';
UPDATE public.leads SET name = name, updated_at = clock_timestamp() WHERE id = 'a9100000-0000-4000-8000-0000000000a1';
SELECT ok((SELECT synced_at IS NULL FROM public.leads WHERE id = 'a9100000-0000-4000-8000-0000000000a1'), 'the same request again is sent again');

-- A delete by hand, and one by the retention sweep.
DELETE FROM public.leads WHERE id = 'a9100000-0000-4000-8000-0000000000a1';
SELECT ok(EXISTS (SELECT 1 FROM public.lead_sync_deletes WHERE lead_id = 'a9100000-0000-4000-8000-0000000000a1'), 'a delete by hand reaches the log');

INSERT INTO public.saas_settings (key, value) VALUES
  ('leads_retention', '{"months": 12, "waitlist_max_months": 24, "waitlist_opened": {}}'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
SELECT ok(public.leads_retention_sweep() >= 1, 'the sweep deletes the old request');
SELECT ok(EXISTS (SELECT 1 FROM public.lead_sync_deletes WHERE lead_id = 'a9100000-0000-4000-8000-0000000000a2'), 'and its delete reaches the log');

SELECT * FROM finish();
ROLLBACK;
