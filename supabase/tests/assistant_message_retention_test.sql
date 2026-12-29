-- seen-salem-employee-task.md, phase 2 (founder question 8): one conversation that goes on, like with a person,
-- and its messages stay 30 days. cleanup_assistant_conversations() deletes each message after 30 days -- not only
-- whole conversations untouched for 30 days -- and a conversation left with no messages goes too.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/assistant_message_retention_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(7);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, subscription_status, is_trial) VALUES
  ('af710000-0000-4000-8000-000000000001', 'Retention Shop', 'ar-owner@example.invalid', 'af610000-0000-4000-8000-0000000000a1', '0500018101', 'active', true, 'mens_tailoring', 'active', false);
SET session_replication_role = DEFAULT;

-- The one that goes on: used today, with a message from 40 days ago and one from today.
INSERT INTO public.assistant_conversations (id, tenant_id, user_id, title, created_at, updated_at) VALUES
  ('af810000-0000-4000-8000-000000000001', 'af710000-0000-4000-8000-000000000001', 'af610000-0000-4000-8000-0000000000a1', 'سالم', now() - interval '60 days', now()),
  -- untouched for 40 days
  ('af810000-0000-4000-8000-000000000002', 'af710000-0000-4000-8000-000000000001', 'af610000-0000-4000-8000-0000000000a1', 'قديمة', now() - interval '60 days', now() - interval '40 days'),
  -- touched today, but all its messages are old
  ('af810000-0000-4000-8000-000000000003', 'af710000-0000-4000-8000-000000000001', 'af610000-0000-4000-8000-0000000000a1', 'فاضية', now() - interval '60 days', now()),
  -- being started this minute: its first message has not come yet
  ('af810000-0000-4000-8000-000000000004', 'af710000-0000-4000-8000-000000000001', 'af610000-0000-4000-8000-0000000000a1', 'جديدة', now(), now());
INSERT INTO public.assistant_messages (conversation_id, role, content, created_at) VALUES
  ('af810000-0000-4000-8000-000000000001', 'user', 'رسالة قديمة', now() - interval '40 days'),
  ('af810000-0000-4000-8000-000000000001', 'user', 'رسالة اليوم', now()),
  ('af810000-0000-4000-8000-000000000002', 'user', 'قديمة', now() - interval '40 days'),
  ('af810000-0000-4000-8000-000000000003', 'assistant', 'قديمة', now() - interval '31 days');

SELECT has_index('public', 'assistant_messages', 'assistant_messages_created_idx', 'the old messages are found by an index');

SELECT lives_ok($$SELECT public.cleanup_assistant_conversations()$$, 'the cleanup runs');

SELECT is((SELECT count(*)::int FROM public.assistant_messages WHERE content = 'رسالة قديمة'), 0, 'a message from 40 days ago is gone from the conversation that goes on');
SELECT is((SELECT count(*)::int FROM public.assistant_messages WHERE content = 'رسالة اليوم'), 1, 'today''s message stays');
SELECT is((SELECT count(*)::int FROM public.assistant_conversations WHERE id = 'af810000-0000-4000-8000-000000000001'), 1, 'the conversation that goes on stays');
SELECT is((SELECT count(*)::int FROM public.assistant_conversations WHERE id IN ('af810000-0000-4000-8000-000000000002', 'af810000-0000-4000-8000-000000000003')), 0,
  'one untouched for 30 days, and one left with no messages, are gone');
SELECT is((SELECT count(*)::int FROM public.assistant_conversations WHERE id = 'af810000-0000-4000-8000-000000000004'), 1,
  'one being started this minute stays, though it has no message yet');

SELECT * FROM finish();
ROLLBACK;
