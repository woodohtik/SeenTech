/**
 * The blog screen (/admin/blog) with its two tabs: the articles, and the
 * site's pages (seen-seo-home-landing-pages-task.md, phase 6). Same screen,
 * same permission.
 *
 * seen-blog-github-token-task.md: the screen reads its link with GitHub once
 * (/api/admin/blog/status): when the key ends, under the tabs, and a refused
 * key and the last successful publish, for both tabs.
 */
import React, { useEffect, useState } from 'react';
import { fetchBlogStatus } from './blogGitHubAlerts';
import { TokenExpiryLine } from './BlogGitHubNotice';
import type { BlogStatus } from '../../shared/blogGitHubCodes';
import AdminBlogEditor from '../AdminBlogEditor';
import SitePagesEditor from './SitePagesEditor';

const TABS = [{ id: 'articles', label: 'المقالات' }, { id: 'pages', label: 'الصفحات' }] as const;
type Tab = (typeof TABS)[number]['id'];

export default function BlogAdminScreen(): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('articles');
  const [status, setStatus] = useState<BlogStatus | null>(null);
  useEffect(() => {
    let alive = true;
    void fetchBlogStatus().then((s) => { if (alive) setStatus(s); });
    return () => { alive = false; };
  }, []);
  const github = { githubCode: status?.github.code ?? null, lastPublishAt: status?.lastPublishAt ?? null };
  return (
    <div className="space-y-8">
      <div role="tablist" aria-label="المدونة وصفحات الموقع" className="flex gap-2 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`blog-admin-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="blog-admin-panel"
            onClick={() => setTab(t.id)}
            className={`min-h-11 px-5 text-base font-black border-b-2 -mb-px transition-colors ${tab === t.id ? 'border-brand text-brand' : 'border-transparent text-content-muted hover:text-content'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <TokenExpiryLine expiresAt={status?.github.tokenExpiresAt ?? null} />
      <div role="tabpanel" id="blog-admin-panel" aria-labelledby={`blog-admin-tab-${tab}`}>
        {tab === 'articles' ? <AdminBlogEditor {...github} /> : <SitePagesEditor {...github} />}
      </div>
    </div>
  );
}
