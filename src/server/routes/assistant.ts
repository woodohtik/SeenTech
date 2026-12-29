import type express from 'express';
import { authenticate, authorize } from "../middleware/authMiddleware.ts";
import { logger } from "../logger.ts";
import { internalError } from '../http';
import { registerAssistantStatusRoute } from './assistantStatus';
import { registerAssistantCardOutcomeRoute } from './assistantCardOutcome';
import { registerSalemNudgeRoutes } from './salemNudges';
import { registerAssistantAnalyticsRoutes } from './assistantAnalytics';
import { ASSISTANT_PERSONA_AND_KNOWLEDGE, SALEM_ERRORS, streamAssistantReply, endTurnWithError } from '../assistantReply';
import { createTurnTimer } from '../assistantTimings';
import { loadAssistantSettings, loadProviderCandidates, loadVerticalContext, beginAssistantTurn, loadAi, loadAssistantTools, logProviderFallback } from '../assistantTurn';
import { flushToolCalls } from '../assistantToolGuard';
import { buildAssistantInstructions, replyTokenLimit } from '../assistantPrompt';
import { buildSalemFinish } from '../salemFinish'; // seen-salem-employee-task.md, phase 1
import { salemTermsBlock } from '../salemTerms';
import { registerAssistantTestRoute } from './assistantTest';
import { registerAssistantSettingsCoreRoutes } from './assistantSettings';
import { budgetGuard, switchedOffNote } from '../assistantControls';

// seen-ai-assistant-redesign-task.md 2-4: the signed-in person's own past conversations (30 days). Never
// anyone else's: every query is filtered by their uid and shop inside assistantHistory.ts.
// S-36 (audit 2026-11-22): whose assistant history this is. On a shared device, after a PIN switch, it is the
// employee who unlocked it -- not the device's account, which every employee on that device shares.
function assistantHistoryOwner(req: any): { tenantId: string; userId: string } {
  return { tenantId: req.user.tenantId, userId: req.user.deviceStaffId ? req.user.staffId : req.user.uid };
}

export function registerAssistantHistoryRoutes(app: express.Express) {
  app.get("/api/assistant/conversations", authenticate, async (req: any, res) => {
    try {
      if (!req.user?.tenantId || !req.user?.uid) return res.status(401).json({ error: 'Unauthorized' });
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { listConversations } = await import("../assistantHistory.ts");
      res.json({ conversations: await listConversations(supabaseAdmin, assistantHistoryOwner(req)) });
    } catch (err: any) {
      internalError(res, "Error in GET /api/assistant/conversations:", err);
    }
  });
  app.get("/api/assistant/conversations/:id", authenticate, async (req: any, res) => {
    try {
      if (!req.user?.tenantId || !req.user?.uid) return res.status(401).json({ error: 'Unauthorized' });
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { isConversationId, readConversation } = await import("../assistantHistory.ts");
      if (!isConversationId(req.params.id)) return res.status(404).json({ error: 'not_found' });
      const conversation = await readConversation(supabaseAdmin, assistantHistoryOwner(req), req.params.id);
      if (!conversation) return res.status(404).json({ error: 'not_found' });
      res.json(conversation);
    } catch (err: any) {
      internalError(res, "Error in GET /api/assistant/conversations/:id:", err);
    }
  });
  app.delete("/api/assistant/conversations/:id", authenticate, async (req: any, res) => {
    try {
      if (!req.user?.tenantId || !req.user?.uid) return res.status(401).json({ error: 'Unauthorized' });
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { isConversationId, deleteConversation } = await import("../assistantHistory.ts");
      if (!isConversationId(req.params.id)) return res.status(404).json({ error: 'not_found' });
      const deleted = await deleteConversation(supabaseAdmin, assistantHistoryOwner(req), req.params.id);
      if (!deleted) return res.status(404).json({ error: 'not_found' });
      res.json({ ok: true });
    } catch (err: any) {
      internalError(res, "Error in DELETE /api/assistant/conversations/:id:", err);
    }
  });
  // seen-ai-assistant-redesign-task.md 2-1: "useful / not useful" on a reply.
  // Any signed-in shop user may rate; the row is theirs and their shop's, and
  // rating the same reply again replaces the earlier rating. Only the question
  // and the tool names are kept, not the answer (founder's decision).
  app.post("/api/assistant-feedback", authenticate, async (req: any, res) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId || !req.user?.uid) return res.status(401).json({ error: 'Unauthorized' });
      const { parseFeedback } = await import("../assistantFeedback.ts");
      const parsed = parseFeedback(req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error });
      const f = parsed.value;
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { error } = await supabaseAdmin.from("assistant_feedback").upsert({
        tenant_id: tenantId,
        user_id: req.user.uid,
        message_key: f.messageKey,
        rating: f.rating,
        comment: f.comment,
        question: f.question,
        tool_names: f.toolNames,
        page: f.page,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,message_key' });
      if (error) return internalError(res, "Error in POST /api/assistant-feedback:", error);
      res.json({ ok: true });
    } catch (err: any) {
      internalError(res, "Error in POST /api/assistant-feedback:", err);
    }
  });
}

export function registerAssistantSettingsRoutes(app: express.Express) {
  app.get("/api/super-admin/assistant-feedback", authenticate, authorize(['super_admin']), async (req: any, res) => {
    try {
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const onlyDown = req.query?.rating === 'down';
      let list = supabaseAdmin
        .from("assistant_feedback")
        .select("id, rating, comment, question, tool_names, page, updated_at, tenants(name)")
        .order("updated_at", { ascending: false })
        .limit(100);
      if (onlyDown) list = list.eq("rating", -1);
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const [{ data, error }, up, down] = await Promise.all([
        list,
        supabaseAdmin.from("assistant_feedback").select("id", { count: 'exact', head: true }).eq("rating", 1).gte("updated_at", since),
        supabaseAdmin.from("assistant_feedback").select("id", { count: 'exact', head: true }).eq("rating", -1).gte("updated_at", since),
      ]);
      if (error) return internalError(res, "Error in GET /api/super-admin/assistant-feedback:", error);
      if (up.error || down.error) return internalError(res, "Error in GET /api/super-admin/assistant-feedback:", up.error || down.error);
      res.json({
        totals: { up: up.count || 0, down: down.count || 0 },
        items: (data || []).map((r: any) => ({
          id: r.id,
          rating: r.rating === 1 ? 'up' : 'down',
          comment: r.comment,
          question: r.question,
          toolNames: r.tool_names || [],
          page: r.page,
          at: r.updated_at,
          shopName: r.tenants?.name || null,
        })),
      });
    } catch (err: any) {
      internalError(res, "Error in GET /api/super-admin/assistant-feedback:", err);
    }
  });
  registerAssistantStatusRoute(app); // "Is the assistant on for this shop, and has its owner turned it on?"
  registerAssistantCardOutcomeRoute(app); // Salem's draft cards: saved or cancelled, into the tool-call log
  registerSalemNudgeRoutes(app); // Salem writes first (seen-salem-employee-task.md, phase 4)
  registerAssistantAnalyticsRoutes(app); // the assistant centre's numbers (seen-assistant-admin-task.md, phase 2)
  registerAssistantSettingsCoreRoutes(app); // read and save the settings, and test a key (routes/assistantSettings.ts)
}

export function registerAssistantChatRoutes(app: express.Express) {
  registerAssistantTestRoute(app);
  // seen-assistant-speed-task.md, phase 0: the clock starts before sign-in is checked.
  const startTurnClock = (req: any, _res: any, next: () => void) => { req.assistantTurnStart = performance.now(); next(); };
  app.post("/api/chat", startTurnClock, authenticate, async (req: any, res) => {
    try {
      const timer = createTurnTimer(undefined, req.assistantTurnStart);
      timer.mark('auth');
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(401).json({ error: 'Unauthorized: No tenant ID found' });

      const { supabaseAdmin } = await import("../supabase-admin.ts");
      // seen-assistant-speed-task.md, phase 2: settings, keys and the activity
      // come from a 60-second cache (assistantTurn.ts).
      const settings = await loadAssistantSettings(supabaseAdmin);
      timer.mark('settings');

      if (!settings) {
        return res.status(500).json({ error: "Assistant settings unavailable" });
      }
      if (!settings.is_enabled) {
        return res.status(403).json({ error: 'assistant_disabled', message: SALEM_ERRORS.disabled });
      }

      // The shop's switch, the owner's consent for this provider, and the day's count -- one call (assistant_begin_turn),
      // same rules and order as the three it replaced. The keys and the tools are ready by the time it answers.
      // Phase 3: the audit rows wait in toolLog and are written once, after the reply.
      const toolCtx = { tenantId, userId: req.user?.uid, userRole: req.user?.role, staffId: req.user?.staffId, timer, toolLog: [] as any[], switches: settings, usage: (await import('../assistantUsage.ts')).createUsageMeter({ tenantId, userId: req.user?.uid, kind: 'chat' }) };
      const [turn, candidates, tools, overBudget] = await Promise.all([
        beginAssistantTurn(supabaseAdmin, tenantId, settings.active_provider || '', settings.daily_message_limit || 0),
        loadProviderCandidates(supabaseAdmin, settings),
        (await loadAssistantTools()).buildAssistantTools(toolCtx),
        budgetGuard.stopped(supabaseAdmin, settings), // seen-assistant-admin-task.md, phase 3: the month's budget, read once a minute
      ]).catch((err) => { logger.error({ err }, '[assistant] starting the turn failed'); return [null, null, null, false] as const; });
      timer.mark('begin_turn');
      if (!turn || !candidates || !tools) return res.status(500).json({ error: "Assistant settings unavailable" });
      // تعطيل خاص بهذا المشترك (منفصل عن المفتاح العام أعلاه) -- طبقة حماية ثانية على الخادم، لا تكتفِ بما يعرضه GET status.
      if (turn.assistantEnabled === false) {
        return res.status(403).json({ error: 'assistant_disabled', message: SALEM_ERRORS.disabledForShop });
      }
      if (!turn.optedIn) { // Decision 15: nothing goes to a provider before the shop's owner has turned the assistant on.
        return res.status(403).json({ error: 'assistant_opt_in_required', message: SALEM_ERRORS.optInRequired });
      }
      if (overBudget) return res.status(503).json({ error: 'budget_reached', message: SALEM_ERRORS.budgetStopped }); // nothing to a provider
      if (turn.dailyLimit > 0 && turn.messageCount !== null && turn.messageCount > turn.dailyLimit) { // the shop's own limit first
        return res.status(429).json({ error: 'daily_limit_reached', message: SALEM_ERRORS.dailyLimit });
      }

      const { messages, userName, page, conversationId, replyId, quote: rawQuote } = req.body || {};
      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "Missing 'messages'" });
      }

      // seen-ai-assistant-redesign-task.md 2-2: today's date in Riyadh and the
      // page the person has open (matched against a fixed list, never copied).
      const { buildVerticalContext } = await import('../assistantContext.ts');
      // The shop's activity and its stage names (seen-verticals-readiness-task.md Phase 7.3).
      const shopVertical = turn.vertical || 'mens_tailoring';
      const vertical = await loadVerticalContext(supabaseAdmin, shopVertical);
      timer.mark('vertical');
      const verticalContext = buildVerticalContext(vertical.nameAr, vertical.stages, vertical.capabilities);
      // Phase 4: the fixed part first, the person and the moment after it (assistantPrompt.ts).
      const instructions = buildAssistantInstructions({
        persona: ASSISTANT_PERSONA_AND_KNOWLEDGE, platformText: (settings.system_prompt ?? '') + switchedOffNote(settings) + (settings.taught_answers ?? ''), terms: salemTermsBlock(shopVertical),
        userName: userName || '', role: req.user?.role, page, verticalContext,
      });

      if (candidates.length === 0) {
        return res.status(503).json({ error: 'assistant_not_configured', message: SALEM_ERRORS.notConfigured });
      }

      const { streamText, stepCountIs } = await loadAi();
      // seen-ai-assistant-zatca-cr-task.md #3: the server's own limit, whatever the client sends (the
      // page already keeps the last 20; this stops any other client or an old cached page).
      const MAX_HISTORY_MESSAGES = 20;
      const conversationMessages: Array<{ role: 'assistant' | 'user'; content: string }> = messages
        .slice(-MAX_HISTORY_MESSAGES)
        .map((m: any) => ({ role: m.role === 'assistant' ? 'assistant' as const : 'user' as const, content: String(m.content || '') }));

      // seen-ai-assistant-redesign-task.md 2-4: keep the conversation for this person. A failure
      // here never stops the answer -- history is a convenience, the reply is the point.
      const history = await import('../assistantHistory.ts');
      const quoting = await import('../assistantQuote.ts'); const quote = quoting.parseQuote(rawQuote);
      const lastQuestion = [...conversationMessages].reverse().find((m) => m.role === 'user')?.content || '';
      // seen-assistant-speed-task.md, phase 2: the question is stored while the
      // model works; the reply waits for it (storeReply needs its row).
      const questionStored: Promise<string | null> = (async () => {
        if (!history.isConversationId(conversationId) || !lastQuestion || !req.user?.uid) return null;
        try {
          const owned = await history.storeQuestion(supabaseAdmin, assistantHistoryOwner(req), conversationId, lastQuestion, quote);
          if (!owned) logger.warn({ tenantId }, '[assistant-history] conversation id belongs to someone else; not stored');
          return owned ? conversationId : null;
        } catch (historyErr) {
          logger.error({ err: historyErr }, '[assistant-history] storing the question failed');
          return null;
        }
      })();
      res.setHeader('Server-Timing', timer.serverTiming());
      // The page hears at once that the question was accepted (phase 2 item 6).
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.write(JSON.stringify({ t: 'status', name: 'thinking' }) + '\n');
      let clientGone = false; // a reply the person stopped is not kept: they never saw the rest of it
      const chat = quoting.withQuote(conversationMessages, quote); // round 2: the quote before the question, as context
      const maxOut = replyTokenLimit(settings.max_tokens, lastQuestion);
      res.on('close', () => { if (!res.writableFinished) clientGone = true; });

      const reply = await streamAssistantReply(
        candidates,
        (model, maxOutputTokensOverride) => streamText({
          model, instructions, messages: chat, temperature: settings.temperature, maxOutputTokens: maxOutputTokensOverride ?? maxOut, tools, stopWhen: stepCountIs(5),
        }),
        res,
        logProviderFallback(supabaseAdmin, req.user, tenantId),
        timer, // then the words wait for the whole reply, and are cleaned and their numbers checked (salemFinish.ts)
        buildSalemFinish({ instructions, messages: chat, tools, temperature: settings.temperature, maxOutputTokens: maxOut, usage: toolCtx.usage }), toolCtx.usage,
        (await import('../assistantUnanswered.ts')).unansweredRecorder(supabaseAdmin, { tenantId, question: lastQuestion, page }), // phase 4: what it couldn't answer
      ).finally(() => Promise.all([flushToolCalls(toolCtx), toolCtx.usage.flush(supabaseAdmin, { stopped: clientGone })])); // + each try's numbers (seen-assistant-admin-task.md)

      const historyId = await questionStored;
      if (historyId && reply && !clientGone) {
        try {
          await history.storeReply(supabaseAdmin, historyId, reply, history.isReplyId(replyId) ? replyId : null);
        } catch (historyErr) {
          logger.error({ err: historyErr }, '[assistant-history] storing the reply failed');
        }
      }
    } catch (err: any) {
      logger.error({ err }, "Error in POST /api/chat");
      endTurnWithError(res, SALEM_ERRORS.friendly);
    }
  });
}
