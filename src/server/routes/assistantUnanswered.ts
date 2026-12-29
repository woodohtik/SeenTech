import type express from 'express';
import { authenticate, authorize } from '../middleware/authMiddleware.ts';
import { logger } from '../logger.ts';
import { UNANSWERED_REASONS, estimateTokens } from '../assistantUnanswered.ts';
import { clearAssistantTurnCache } from '../assistantTurn.ts';

// seen-assistant-admin-task.md, phase 4: the «ما رد عليها» tab and the taught answers. The super admin only
// (criterion 11). The questions come hidden from the database; nothing here adds a name.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ['new', 'working', 'solved', 'ignored'] as const;
const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** A taught answer as sent: a question up to 200 letters and an answer up to 500 (founder question 15). */
export function parseAnswer(b: any): { question: string; answer: string } | { error: string } {
  const question = typeof b?.question === 'string' ? b.question.trim() : '';
  const answer = typeof b?.answer === 'string' ? b.answer.trim() : '';
  if (!question || question.length > 200) return { error: 'السؤال من حرف إلى 200 حرف' };
  if (!answer || answer.length > 500) return { error: 'الجواب من حرف إلى 500 حرف' };
  return { question, answer };
}

export function registerAssistantUnansweredRoutes(app: express.Express) {
  const admin = [authenticate, authorize(['super_admin'])];
  const db = async () => (await import('../supabase-admin.ts')).supabaseAdmin;
  const fail = (res: any, where: string, err: unknown) => {
    logger.error({ err }, `[assistant-unanswered] ${where}`);
    return res.status(500).json({ error: 'server' });
  };

  app.get('/api/super-admin/assistant-unanswered', ...admin, async (_req: any, res) => {
    const { data, error } = await (await db()).rpc('assistant_unanswered_list');
    if (error) return fail(res, 'list', error);
    res.json(data ?? { new_count: 0, topics: [] });
  });

  app.patch('/api/super-admin/assistant-unanswered/:id', ...admin, async (req: any, res) => {
    const status = req.body?.status;
    if (!isUuid(req.params.id) || !(STATUSES as readonly string[]).includes(status)) return res.status(400).json({ error: 'bad_request' });
    const { error } = await (await db()).from('assistant_unanswered_topics')
      .update({ status, solved_at: status === 'solved' ? new Date().toISOString() : null }).eq('id', req.params.id);
    if (error) return fail(res, 'status', error);
    res.json({ ok: true });
  });

  app.post('/api/super-admin/assistant-unanswered/merge', ...admin, async (req: any, res) => {
    const { from, into } = req.body || {};
    if (!isUuid(from) || !isUuid(into) || from === into) return res.status(400).json({ error: 'bad_request' });
    const { error } = await (await db()).rpc('assistant_merge_topics', { p_from: from, p_into: into });
    if (error) return fail(res, 'merge', error);
    res.json({ ok: true });
  });

  // Item 4: a «not helpful» rating moved to the list, with the reason and topic the admin picks.
  app.post('/api/super-admin/assistant-feedback/:id/unanswered', ...admin, async (req: any, res) => {
    const reason = req.body?.reason;
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 40) : '';
    if (!isUuid(req.params.id) || !(UNANSWERED_REASONS as readonly string[]).includes(reason) || !topic) return res.status(400).json({ error: 'bad_request' });
    const supabaseAdmin = await db();
    const { data: rating, error: readErr } = await supabaseAdmin.from('assistant_feedback').select('tenant_id, question, page').eq('id', req.params.id).maybeSingle();
    if (readErr) return fail(res, 'rating', readErr);
    if (!rating?.question) return res.status(404).json({ error: 'not_found' });
    const { error } = await supabaseAdmin.rpc('assistant_record_unanswered', {
      p: { tenant_id: rating.tenant_id, question: rating.question, reason, topic, page: rating.page, source: 'rating' },
    });
    if (error) return fail(res, 'from rating', error);
    res.json({ ok: true });
  });

  // Item 8: the taught answers, in every shop's instructions within the minute (here at once: the cache is cleared).
  app.get('/api/super-admin/assistant-answers', ...admin, async (_req: any, res) => {
    const { data, error } = await (await db()).from('assistant_answers').select('id, topic_id, question, answer, created_by, updated_at').order('created_at');
    if (error) return fail(res, 'answers', error);
    const items = data ?? [];
    const { taughtAnswersBlock } = await import('../assistantUnanswered.ts');
    res.json({ items, max: 50, tokens: estimateTokens(taughtAnswersBlock(items)) });
  });

  app.post('/api/super-admin/assistant-answers', ...admin, async (req: any, res) => {
    const parsed = parseAnswer(req.body);
    if ('error' in parsed) return res.status(400).json(parsed);
    const topic = req.body?.topicId ?? null;
    if (topic !== null && !isUuid(topic)) return res.status(400).json({ error: 'bad_request' });
    const { data, error } = await (await db()).rpc('assistant_save_answer', { p_topic: topic, p_question: parsed.question, p_answer: parsed.answer, p_by: req.user?.email ?? null });
    if (error && /assistant_answers_full/.test(error.message)) return res.status(409).json({ error: 'full', message: 'وصلت 50 جواب. احذف واحد قبل ما تضيف.' });
    if (error) return fail(res, 'save answer', error);
    clearAssistantTurnCache();
    res.json({ id: data });
  });

  app.put('/api/super-admin/assistant-answers/:id', ...admin, async (req: any, res) => {
    const parsed = parseAnswer(req.body);
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'bad_request' });
    if ('error' in parsed) return res.status(400).json(parsed);
    const { error } = await (await db()).from('assistant_answers').update({ ...parsed, updated_at: new Date().toISOString() }).eq('id', req.params.id);
    if (error) return fail(res, 'edit answer', error);
    clearAssistantTurnCache();
    res.json({ ok: true });
  });

  app.delete('/api/super-admin/assistant-answers/:id', ...admin, async (req: any, res) => {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: 'bad_request' });
    const { error } = await (await db()).from('assistant_answers').delete().eq('id', req.params.id);
    if (error) return fail(res, 'delete answer', error);
    clearAssistantTurnCache();
    res.json({ ok: true });
  });
}
