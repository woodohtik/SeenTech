import type express from 'express';
import { logger } from "../logger.ts";

export function registerHealthRoutes(app: express.Express) {
  // seen-deep-technical-audit.md -- حرج #8: كان يُرجع "ok" دائماً حتى لو
  // قاعدة البيانات معطوبة بالكامل، فلا قيمة فعلية لربطه بمراقبة توقف خارجية.
  // فحص حقيقي الآن: استعلام خفيف فعلي (بلا بيانات، head فقط) بمهلة قصيرة.
  // seen-performance-first-open-login-task.md Phase 5: the client's
  // connectivity check. Answers at once without touching the database, so a
  // tab checking "am I online" no longer queries Supabase each time;
  // /api/health below keeps the database check for server monitoring.
  app.get("/api/ping", (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true });
  });
  app.get("/api/health", async (req, res) => {
    try {
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5_000);
      const { error } = await supabaseAdmin
        .from("tenants")
        .select("id", { head: true, count: "exact" })
        .limit(1)
        .abortSignal(controller.signal);
      clearTimeout(timeout);
      if (error) throw error;
      res.json({ status: "ok" });
    } catch (err: any) {
      logger.error({ err }, "[health] database check failed");
      res.status(503).json({ status: "error", database: "unreachable" });
    }
  });
}
