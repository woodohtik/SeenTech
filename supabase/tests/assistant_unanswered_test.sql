-- seen-assistant-admin-task.md, phase 4 (20270324000000_assistant_unanswered.sql): the questions Salem couldn't answer.
--  * a question with a phone, an email and an order number is kept without them; so is Salem's reply (criterion 12).
--  * the same topic, written with أ or ا, ة or ه, extra spaces, is one topic counted twice.
--  * a topic marked «solved» that is asked again comes back «new», marked as back after the fix.
--  * two topics merged: one topic with both counts, and the merged one's later questions go to it.
--  * after 90 days the text is wiped and the topic and its count stay (criterion 12).
--  * the taught answers: at most 50, each up to 500 letters; saving one marks its topic «solved».
--  * none of it is open to a signed-in user or anonymous.
--
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/assistant_unanswered_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(26);

SET session_replication_role = replica;
INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, status, is_test, vertical, subscription_status, is_trial, assistant_enabled) VALUES
  ('a4100000-0000-4000-8000-000000000001', 'AU Shop One', 'au-1@example.invalid', NULL, '0500019301', 'active', true, 'mens_tailoring', 'active', false, true),
  ('a4100000-0000-4000-8000-000000000002', 'AU Shop Two', 'au-2@example.invalid', NULL, '0500019302', 'active', true, 'mens_tailoring', 'active', false, true);
SET session_replication_role = DEFAULT;

-- 1-5: what is hidden before it is kept.
SELECT is(assistant_mask('جوال الزبون 0551234567 وإيميله a.b@example.com وطلب 1045'), 'جوال الزبون [رقم] وإيميله [إيميل] وطلب [رقم]', 'a phone, an email and an order number are hidden');
SELECT is(assistant_mask('+966 55 123 4567'), '[رقم]', 'a phone written with spaces and a country code is one hidden number');
SELECT is(assistant_mask('٠٥٥١٢٣٤٥٦٧'), '[رقم]', 'a phone in Arabic digits is hidden too');
SELECT is(assistant_mask('عندي 3 ثياب و 12 متر'), 'عندي 3 ثياب و 12 متر', 'numbers under 4 digits stay');
SELECT is(assistant_mask(NULL), NULL, 'nothing stays nothing');

-- 6-8: one topic, however it is written.
SELECT is(assistant_topic_key('  تعديل  الفاتورة '), assistant_topic_key('تعديل الفاتوره'), 'ة and ه, and the spaces, are one topic');
SELECT is(assistant_topic_key('إضافة موظف'), assistant_topic_key('اضافة موظف'), 'أ/إ and ا are one topic');
SELECT isnt(assistant_topic_key('تعديل الفاتورة'), assistant_topic_key('حذف الفاتورة'), 'two different topics stay two');

-- 9-14: recording.
SELECT lives_ok($$SELECT assistant_record_unanswered(jsonb_build_object('tenant_id', 'a4100000-0000-4000-8000-000000000001',
  'question', 'كيف أعدّل فاتورة 1045 للزبون 0551234567؟', 'reply', 'هذي ما عندي خبر عنها، جوال 0551234567', 'reason', 'no_explain',
  'topic', 'تعديل الفاتورة', 'page', 'sales', 'channel', 'app', 'input', 'text'))$$, 'a question Salem could not answer is recorded');
SELECT is((SELECT question FROM assistant_unanswered ORDER BY id DESC LIMIT 1), 'كيف أعدّل فاتورة [رقم] للزبون [رقم]؟', 'the question is kept without the phone or the order number');
SELECT is((SELECT reply FROM assistant_unanswered ORDER BY id DESC LIMIT 1), 'هذي ما عندي خبر عنها، جوال [رقم]', 'so is Salem''s reply');
SELECT lives_ok($$SELECT assistant_record_unanswered(jsonb_build_object('tenant_id', 'a4100000-0000-4000-8000-000000000002',
  'question', 'تعديل الفاتوره كيف؟', 'reason', 'no_explain', 'topic', 'تعديل  الفاتوره', 'channel', 'app', 'input', 'voice'))$$, 'the same topic from another shop');
SELECT is((SELECT asked FROM assistant_unanswered_topics WHERE topic_key = assistant_topic_key('تعديل الفاتورة')), 2, 'one topic, asked twice');
SELECT throws_ok($$SELECT assistant_record_unanswered(jsonb_build_object('tenant_id', 'a4100000-0000-4000-8000-000000000001', 'question', 'x', 'reason', 'daily_limit', 'topic', 'x'))$$,
  '22023', NULL, 'a reason outside the six is refused (the daily limit is not «unanswered»)');

-- 15-17: solved, then asked again.
UPDATE assistant_unanswered_topics SET status = 'solved', solved_at = now() WHERE topic_key = assistant_topic_key('تعديل الفاتورة');
SELECT assistant_record_unanswered(jsonb_build_object('tenant_id', 'a4100000-0000-4000-8000-000000000001', 'question', 'وين أعدل الفاتورة', 'reason', 'no_explain', 'topic', 'تعديل الفاتورة'));
SELECT is((SELECT status FROM assistant_unanswered_topics WHERE topic_key = assistant_topic_key('تعديل الفاتورة')), 'new', 'asked again after «solved»: new again');
SELECT is((SELECT came_back FROM assistant_unanswered_topics WHERE topic_key = assistant_topic_key('تعديل الفاتورة')), true, '... and marked as back after the fix');
SELECT is((SELECT asked FROM assistant_unanswered_topics WHERE topic_key = assistant_topic_key('تعديل الفاتورة')), 3, '... counted');

-- 18-20: merging two topics.
SELECT assistant_record_unanswered(jsonb_build_object('tenant_id', 'a4100000-0000-4000-8000-000000000001', 'question', 'أصلح فاتورة', 'reason', 'no_explain', 'topic', 'تصحيح فاتورة'));
SELECT assistant_merge_topics((SELECT id FROM assistant_unanswered_topics WHERE topic_key = assistant_topic_key('تصحيح فاتورة')),
                              (SELECT id FROM assistant_unanswered_topics WHERE topic_key = assistant_topic_key('تعديل الفاتورة')));
SELECT is((SELECT asked FROM assistant_unanswered_topics WHERE topic_key = assistant_topic_key('تعديل الفاتورة')), 4, 'merged: one topic with both counts');
SELECT assistant_record_unanswered(jsonb_build_object('tenant_id', 'a4100000-0000-4000-8000-000000000002', 'question', 'تصحيح فاتورة؟', 'reason', 'no_explain', 'topic', 'تصحيح فاتورة'));
SELECT is((SELECT asked FROM assistant_unanswered_topics WHERE topic_key = assistant_topic_key('تعديل الفاتورة')), 5, 'the merged topic''s next question goes to the one it joined');
SELECT is((SELECT count(*)::int FROM assistant_unanswered u JOIN assistant_unanswered_topics t ON t.id = u.topic_id
            WHERE t.topic_key = assistant_topic_key('تعديل الفاتورة')), 5, '... with all five questions');

-- 21-22: 90 days.
UPDATE assistant_unanswered SET at = now() - interval '91 days' WHERE tenant_id = 'a4100000-0000-4000-8000-000000000002';
SELECT cleanup_assistant_unanswered();
SELECT is((SELECT count(*)::int FROM assistant_unanswered WHERE tenant_id = 'a4100000-0000-4000-8000-000000000002' AND (question IS NOT NULL OR reply IS NOT NULL)), 0,
  'after 90 days the text is wiped');
SELECT is((SELECT asked FROM assistant_unanswered_topics WHERE topic_key = assistant_topic_key('تعديل الفاتورة')), 5, '... and the topic and its count stay');

-- 23-24: teaching the answer.
SELECT assistant_save_answer((SELECT id FROM assistant_unanswered_topics WHERE topic_key = assistant_topic_key('تعديل الفاتورة')),
  'كيف أعدل الفاتورة؟', 'من المبيعات افتح الفاتورة واضغط تعديل.', 'founder@example.invalid');
SELECT is((SELECT status FROM assistant_unanswered_topics WHERE topic_key = assistant_topic_key('تعديل الفاتورة')), 'solved', 'saving the answer marks the topic solved');
SELECT throws_ok($$INSERT INTO assistant_answers (question, answer) VALUES ('q', repeat('a', 501))$$, '23514', NULL, 'an answer over 500 letters is refused');

-- 25-26: closed to everyone but the server.
SELECT is((SELECT count(*)::int FROM information_schema.role_table_grants
            WHERE grantee IN ('anon', 'authenticated') AND table_name IN ('assistant_unanswered', 'assistant_unanswered_topics', 'assistant_answers')), 0,
  'no table is open to a signed-in user or anonymous');
SELECT is((SELECT count(*)::int FROM information_schema.routine_privileges
            WHERE grantee IN ('anon', 'authenticated', 'PUBLIC') AND routine_name IN ('assistant_record_unanswered', 'assistant_merge_topics',
              'assistant_save_answer', 'assistant_unanswered_list', 'cleanup_assistant_unanswered')), 0,
  'no function is open to a signed-in user or anonymous');

SELECT * FROM finish();
ROLLBACK;
