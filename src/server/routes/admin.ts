import type express from 'express';
import { authenticate, authorize } from "../middleware/authMiddleware.ts";
import { listArticles, getArticle, createArticle, updateArticle, deleteArticle, previewArticle } from "../blogAdmin.ts";
import { asyncHandler } from '../http';
import { listSitePages, getSitePage, saveSitePage, previewSitePage } from '../sitePagesAdmin.ts';
import { sweepBlog } from "./cron.ts";
import { blogWritesAllowed, refuseBlogWrite } from '../blogWrites.ts';
import { blogStatus, sweepFailureReply } from '../blogHealth.ts';

export function registerAdminRoutes(app: express.Express) {
  // Example Protected Route: Only accessible by Super Admin
  app.get("/api/admin/stats", authenticate, authorize(['super_admin']), (req, res) => {
    res.json({
      message: "Welcome Super Admin",
      stats: { totalTenants: 10, revenue: 50000 }
    });
  });
  // Blog admin CRUD -- backed by the GitHub Contents API (src/server/blogAdmin.ts).
  app.get("/api/admin/blog/articles", authenticate, authorize(['super_admin']), asyncHandler(listArticles));
  app.get("/api/admin/blog/articles/:slug", authenticate, authorize(['super_admin']), asyncHandler(getArticle));
  app.post("/api/admin/blog/articles", authenticate, authorize(['super_admin']), asyncHandler(createArticle));
  app.put("/api/admin/blog/articles/:slug", authenticate, authorize(['super_admin']), asyncHandler(updateArticle));
  app.delete("/api/admin/blog/articles/:slug", authenticate, authorize(['super_admin']), asyncHandler(deleteArticle));
  app.post("/api/admin/blog/preview", authenticate, authorize(['super_admin']), asyncHandler(previewArticle));
  // The «الصفحات» tab of the same screen, with the blog's own permission (src/server/sitePagesAdmin.ts).
  app.get("/api/admin/site-pages", authenticate, authorize(['super_admin']), asyncHandler(listSitePages));
  app.get("/api/admin/site-pages/:key", authenticate, authorize(['super_admin']), asyncHandler(getSitePage));
  app.put("/api/admin/site-pages/:key", authenticate, authorize(['super_admin']), asyncHandler(saveSitePage));
  app.post("/api/admin/site-pages/:key/preview", authenticate, authorize(['super_admin']), asyncHandler(previewSitePage));
}

export function registerBlogPublishNowRoutes(app: express.Express) {
  // «انشر الآن» in the blog admin: the sweep, now (the blog's own permission).
  app.post("/api/admin/blog/publish-now", authenticate, authorize(['super_admin']), asyncHandler(async (_req: any, res) => {
    if (!blogWritesAllowed()) return refuseBlogWrite(res);
    let result: Awaited<ReturnType<typeof sweepBlog>>;
    try {
      result = await sweepBlog(true);
    } catch (err) {
      // seen-blog-github-token-task.md, phase 3 item 2: the same clear message as the screen's.
      const reply = sweepFailureReply(err);
      return res.status(reply.status).json(reply.body);
    }
    res.status(200).json({ ok: true, rebuilt: result.rebuilt });
  }));
  // seen-blog-github-token-task.md, phases 2 and 3: whether GitHub takes the key and when it ends,
  // the last successful publish, and a failed sweep -- for the blog screen and the platform admin's bell.
  app.get("/api/admin/blog/status", authenticate, authorize(['super_admin']), asyncHandler(blogStatus));
}
