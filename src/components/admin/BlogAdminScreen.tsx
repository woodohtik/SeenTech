/**
 * The blog screen (/admin/blog) with its two tabs: the articles, and the
 * site's pages (seen-seo-home-landing-pages-task.md, phase 6). Same screen,
 * same permission.
 */
import React, { useState } from 'react';
import AdminBlogEditor from '../AdminBlogEditor';
import SitePagesEditor from './SitePagesEditor';

const TABS = [{ id: 'articles', label: 'المقالات' }, { id: 'pages', label: 'الصفحات' }] as const;
type Tab = (typeof TABS)[number]['id'];

export default function BlogAdminScreen(): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('articles');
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
      <div role="tabpanel" id="blog-admin-panel" aria-labelledby={`blog-admin-tab-${tab}`}>
        {tab === 'articles' ? <AdminBlogEditor /> : <SitePagesEditor />}
      </div>
    </div>
  );
}
