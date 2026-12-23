import type express from 'express';
import crypto from "crypto";
import { captureServerException, logger } from "../logger.ts";
import { BlogSweepError, noteSweepFailure, noteSweepSuccess, saasSettingsStore, sweepFailureReply } from "../blogHealth.ts";
import { blogGitHubCode } from "../blogGitHubFailure.ts";
import { fetchAllArticles } from "../blogAdmin.ts";
import { asyncHandler, internalError } from '../http';
import { ZatcaSendResult, zatcaSendInvoice, zatcaSendCreditNote } from '../zatcaSend';
import { blogWritesAllowed } from '../blogWrites.ts';
import { registerLeadsSyncRoute } from './leadsSync';
import { registerIndexNowRoute } from './indexnowRoute';

// =============================================================================
// seen-ai-assistant-zatca-cr-task.md, ZATCA #2: مراقبة انتهاء صلاحية شهادات
// زاتكا -- Vercel Cron يستدعي هذا المسار يومياً (vercel.json). لا جلسة
// مستخدم هنا (لا "authenticate" العادية) -- التحقق عبر CRON_SECRET فقط، بنفس
// الطريقة الموصى بها من Vercel نفسها لحماية مسارات الـcron من أي استدعاء
// عام غير مصرَّح به (vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs).
// يُنبِّه مرة واحدة فقط لكل شهادة (عبر expiry_alert_sent_at) -- لا نفس
// التنبيه كل يوم حتى يتجدد الاتصال.
// =============================================================================
const ZATCA_CERT_EXPIRY_ALERT_WINDOW_DAYS = 30;

async function sweepBlog(force: boolean) {
  // Staging writes nothing to git (blogWrites.ts): no rebuild marker there.
  if (!blogWritesAllowed()) return { rebuilt: false, reason: 'production-only' as const };
  const { supabaseAdmin } = await import("../supabase-admin.ts");
  const { runBlogSweep } = await import("../blogSweep.ts");
  const { getBranchHeadMessage } = await import("../blogGitHub.ts");
  const { touchRebuildMarker } = await import("../blogDeployHook.ts");
  // Read after the claim (seen-cron-timers-to-database-task.md): a sweep right after one that built sees it.
  const lastSweepAt = async () => {
    const { data: lastSweepSetting } = await supabaseAdmin
      .from('saas_settings')
      .select('value')
      .eq('key', 'blog_last_rebuild_sweep_at')
      .maybeSingle();
    return typeof lastSweepSetting?.value === 'string' ? new Date(lastSweepSetting.value) : new Date(0);
  };
  // GitHub's backup timer and the database's in the same minute: one sweep, the other answers «busy».
  const claim = async () => {
    const { data, error } = await supabaseAdmin.rpc('app_claim_blog_sweep');
    if (error) throw error;
    return data === true;
  };
  const now = new Date();
  // seen-blog-github-token-task.md, phase 3: all three steps read or write GitHub. A failure was a
  // generic 500 that nobody saw; now it goes to Sentry with its code once a day, and is kept for
  // the platform admin's bell (blogHealth.ts).
  const store = await saasSettingsStore();
  let result: Awaited<ReturnType<typeof runBlogSweep>>;
  try {
    result = await runBlogSweep({
      headMessage: getBranchHeadMessage,
      articles: fetchAllArticles,
      lastSweepAt, now, force, claim,
      rebuild: touchRebuildMarker,
    });
  } catch (err) {
    const failure = await noteSweepFailure(err, now, store, (e, context) => {
      logger.error({ code: context.code }, '[blog] the sweep failed');
      void captureServerException(e, context);
    }).catch(() => null);
    throw new BlogSweepError(failure?.code ?? blogGitHubCode(err), err);
  }
  await noteSweepSuccess(store).catch((err) => logger.warn({ err }, '[blog] could not clear the kept sweep failure'));
  if (result.rebuilt) {
    await supabaseAdmin
      .from('saas_settings')
      .upsert({ key: 'blog_last_rebuild_sweep_at', value: now.toISOString(), updated_at: now.toISOString() });
  }
  return result;
}

export function registerCronRoutes(app: express.Express) {
  registerLeadsSyncRoute(app); // GET /api/cron/leads-sync (seen-leads-sheet-crm-task.md)
  registerIndexNowRoute(app); // /api/cron/indexnow, after the sweep (seen-indexnow-task.md)
  app.get("/api/cron/zatca-cert-expiry-check", asyncHandler(async (req: any, res) => {
    // seen-status-fix-regressions-task.md item 8: constant-time secret
    // comparison, same pattern as /api/cron/blog-rebuild-sweep (SRV-10) --
    // a plain `!==` leaks timing information proportional to how many
    // leading characters match.
    const cronSecret = (process.env.CRON_SECRET || '').trim();
    const providedAuth = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const expectedAuth = `Bearer ${cronSecret}`;
    const providedBuf = Buffer.from(providedAuth);
    const expectedBuf = Buffer.from(expectedAuth);
    const authMatches = cronSecret.length > 0
      && providedBuf.length === expectedBuf.length
      && crypto.timingSafeEqual(providedBuf, expectedBuf);
    if (!authMatches) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const cutoff = new Date(Date.now() + ZATCA_CERT_EXPIRY_ALERT_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();

    // P6 (ZATCA-15): certificates saved before the expiry could be read have
    // no expires_at, and the query below skips those -- fill it in from the
    // stored certificate first, so they are warned about too.
    let backfilled = 0;
    const { extractCertificateExpiry } = await import('../zatcaCrypto.ts');
    const { data: undated } = await supabaseAdmin
      .from('zatca_credentials')
      .select('tenant_id, csid_type, certificate')
      .is('expires_at', null)
      .not('certificate', 'is', null)
      .limit(200);
    for (const row of undated || []) {
      const expiry = extractCertificateExpiry(String(row.certificate || ''));
      if (!expiry) continue;
      const { error: fillError } = await supabaseAdmin
        .from('zatca_credentials')
        .update({ expires_at: expiry.toISOString() })
        .eq('tenant_id', row.tenant_id)
        .eq('csid_type', row.csid_type);
      if (!fillError) backfilled++;
    }

    const { data: expiringSoon, error } = await supabaseAdmin
      .from('zatca_credentials')
      .select('tenant_id, csid_type, expires_at')
      .eq('csid_type', 'production')
      .not('expires_at', 'is', null)
      .lte('expires_at', cutoff)
      .is('expiry_alert_sent_at', null);
    if (error) return internalError(res, "Error in GET /api/cron/zatca-cert-expiry-check:", error);

    let alerted = 0;
    for (const row of expiringSoon || []) {
      const daysLeft = Math.max(0, Math.ceil((new Date(row.expires_at).getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
      try {
        await supabaseAdmin.from('notifications').insert({
          tenant_id: row.tenant_id,
          title: 'شهادة زاتكا تقترب من انتهاء الصلاحية',
          message: `شهادة زاتكا (CSID) الخاصة بمتجرك ستنتهي خلال ${daysLeft} يوماً تقريباً. تواصل مع زاتكا لتجديدها قبل الانتهاء لتفادي توقف إصدار الفواتير الإلكترونية.`,
          type: 'alert',
          status: 'unread',
          metadata: { source: 'zatca_cert_expiry', expires_at: row.expires_at, days_left: daysLeft, kind: 'zatca_cert_expiry', params: { days: daysLeft } },
        });
        await supabaseAdmin
          .from('zatca_credentials')
          .update({ expiry_alert_sent_at: new Date().toISOString() })
          .eq('tenant_id', row.tenant_id)
          .eq('csid_type', 'production');
        alerted++;
      } catch (err) {
        logger.error({ err, tenantId: row.tenant_id }, '[cron/zatca-cert-expiry-check] failed to alert one tenant -- continuing with the rest');
      }
    }

    res.json({ ok: true, checked: (expiringSoon || []).length, alerted, backfilled });
  }));
  // seen-readiness-fixes-task.md P6 (PLATFORM-20) -- the database's scheduled
  // jobs, checked once a day (.github/workflows/platform-health.yml). Answers
  // 200 with ok:false and the problems, so the workflow fails and someone is
  // told; CRON_SECRET only.
  app.get("/api/cron/platform-health", asyncHandler(async (req: any, res) => {
    const cronSecret = (process.env.CRON_SECRET || '').trim();
    const providedBuf = Buffer.from(typeof req.headers.authorization === 'string' ? req.headers.authorization : '');
    const expectedBuf = Buffer.from(`Bearer ${cronSecret}`);
    if (!(cronSecret.length > 0 && providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf))) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const { cronProblems } = await import('../cronHealth.ts');
    const { data, error } = await supabaseAdmin.rpc('saas_cron_health');
    if (error) return internalError(res, "Error in GET /api/cron/platform-health:", error);
    // seen-cron-timers-to-database-task.md: what the routes answered the database's calls (pg_net).
    const { httpProblems } = await import('../cronHealth.ts');
    const { data: failures, error: failuresError } = await supabaseAdmin.rpc('app_cron_http_failures');
    if (failuresError) return internalError(res, "Error in GET /api/cron/platform-health (calls):", failuresError);
    const problems = [...cronProblems(data as any), ...httpProblems(failures as any)];
    if (problems.length > 0) logger.error({ problems }, '[cron/platform-health] scheduled jobs need attention');
    res.json({ ok: problems.length === 0, problems, jobs: ((data as any)?.jobs || []).length });
  }));
  // seen-readiness-fixes-task.md P2.4 -- the ZATCA queue worker. Sends the
  // invoices and credit notes that are due (public.zatca_submissions), the same
  // send the cashier's device asks for, and records the outcome: retried with a
  // growing delay when ZATCA cannot be reached, kept with its reason when ZATCA
  // rejects it. Scheduled by .github/workflows/zatca-queue.yml; CRON_SECRET only.
  app.all("/api/cron/zatca-queue", asyncHandler(async (req: any, res) => {
    const cronSecret = (process.env.CRON_SECRET || '').trim();
    const providedAuth = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const expectedAuth = `Bearer ${cronSecret}`;
    const providedBuf = Buffer.from(providedAuth);
    const expectedBuf = Buffer.from(expectedAuth);
    const authMatches = cronSecret.length > 0
      && providedBuf.length === expectedBuf.length
      && crypto.timingSafeEqual(providedBuf, expectedBuf);
    if (!authMatches) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const { classifyZatcaSend } = await import('../zatcaQueue.ts');
    const { data: rows, error } = await supabaseAdmin.rpc('zatca_claim_submissions', { p_limit: 20 });
    if (error) return internalError(res, 'Error in /api/cron/zatca-queue (claim):', error);

    const summary: Record<string, number> = { sent: 0, retry: 0, rejected: 0, failed: 0, not_applicable: 0 };
    for (const row of (rows || []) as Array<{ id: string; tenant_id: string; kind: string; ref_id: string }>) {
      let outcome: { status: string; error: string | null };
      let result: ZatcaSendResult | null = null;
      try {
        result = row.kind === 'invoice'
          ? await zatcaSendInvoice(row.tenant_id, row.ref_id)
          : await zatcaSendCreditNote(row.tenant_id, row.ref_id);
        outcome = classifyZatcaSend(result);
      } catch (err: any) {
        outcome = { status: 'retry', error: String(err?.message || err).slice(0, 500) };
      }
      await supabaseAdmin.rpc('zatca_finish_submission', {
        p_id: row.id, p_status: outcome.status, p_error: outcome.error, p_result: result?.body ?? null,
      });
      summary[outcome.status] = (summary[outcome.status] || 0) + 1;
    }
    logger.info({ claimed: (rows || []).length, ...summary }, '[cron/zatca-queue]');
    return res.json({ ok: true, claimed: (rows || []).length, ...summary });
  }));
  // Vercel Cron يستدعي هذا المسار دورياً (vercel.json) ليدفع إعادة بناء الموقع
  // بعد تعديلات المقالات المجمَّعة -- نفس نمط حماية CRON_SECRET أعلاه، بلا جلسة
  // مستخدم (لا "authenticate" العادية).
  //
  // seen-cto-sprint0-critical-fixes-task.md item 10 (BLOG-01, BLOG-02):
  // - الورك فلو الخارجي (.github/workflows/blog-rebuild-sweep.yml) يستدعي
  //   هذا المسار بـ POST؛ كان مسجَّلاً GET فقط فيرجع 404 دائماً (ينشر
  //   إخفاق ومنذ البداية لم يُشغِّل إعادة بناء واحدة) -- app.all يقبل الآن
  //   كل الطرق (GET لأي استدعاء Cron مستقبلي، POST للورك فلو الحالي).
  // - لا يُشغَّل إعادة بناء -- أي نشر كامل للتطبيق -- بلا شرط في كل استدعاء
  //   (كل 15 دقيقة على مضيفين): نقرأ وقت آخر "sweep" ناجح من
  //   saas_settings['blog_last_rebuild_sweep_at'] ولا نستدعي
  //   triggerBlogRebuild() إلا إذا وُجدت مقالة واحدة على الأقل أصبح
  //   publishDate لها مستحقاً (بين ذلك الوقت والآن) -- يطابق توصية المراجعة
  //   نفسها: "fire hook only if due".
  // - السر يُقارن بزمن ثابت (crypto.timingSafeEqual) بدل `!==` العادية (SRV-10).
  app.all("/api/cron/blog-rebuild-sweep", asyncHandler(async (req: any, res) => {
    const cronSecret = (process.env.CRON_SECRET || '').trim();
    const providedAuth = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const expectedAuth = `Bearer ${cronSecret}`;
    const providedBuf = Buffer.from(providedAuth);
    const expectedBuf = Buffer.from(expectedAuth);
    const authMatches = cronSecret.length > 0
      && providedBuf.length === expectedBuf.length
      && crypto.timingSafeEqual(providedBuf, expectedBuf);
    if (!authMatches) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    // seen-vercel-usage-round2-task.md, phase 3: one build for every pending
    // post (a save commits with [blog-pending], which the Ignored Build Step
    // skips) and for a scheduled post that came due -- as one marker commit
    // without the tag, so it builds with or without a Deploy Hook.
    let result: Awaited<ReturnType<typeof sweepBlog>>;
    try {
      result = await sweepBlog(false);
    } catch (err) {
      // A 502 with the code: the workflow that calls this goes red, as before, and says why.
      const reply = sweepFailureReply(err);
      return res.status(reply.status).json({ ok: false, ...reply.body });
    }
    res.status(200).json({ ok: true, rebuilt: result.rebuilt, reason: result.reason });
  }));
}

export { sweepBlog };
