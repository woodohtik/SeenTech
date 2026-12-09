/**
 * The «الصفحات» tab of the blog screen (seen-seo-home-landing-pages-task.md,
 * phase 6): the site's seven pages, edited in fields and saved through the
 * server to GitHub like the articles (src/server/sitePagesAdmin.ts). The
 * address, the kind of page and its target keyword are shown and cannot be
 * changed; no page is added or removed. A save the checks refuse says why,
 * and the preview shows the page as the site would build it. The home page
 * also has the text of its own sections (HomePageFields.tsx).
 *
 * seen-blog-github-token-task.md: when GitHub refuses, the reason and the fix
 * (BlogGitHubNotice.tsx); with a refused key, «حفظ التعديلات» and «انشر
 * الآن» are off. The last successful publish is under «انشر الآن».
 */
import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle, FileText, Pencil, XCircle } from 'lucide-react';
import { extractErrorMessage, FIELD_CLASS, getAuthHeader } from '../AdminBlogEditor';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import HomePageFields, { HomeSectionPoints, type HomeFieldsValue } from './HomePageFields';
import { BlogGitHubProblem, LastPublishLine } from './BlogGitHubNotice';
import { isBlogGitHubCode, type BlogGitHubCode } from '../../shared/blogGitHubCodes';

interface PageRow { key: string; path: string; name: string; kind: 'home' | 'landing' | 'waitlist' }
interface PageFields {
  title: string; description: string; h1: string; intro: string;
  sections: { heading: string; body: string }[];
  faq: { q: string; a: string }[];
  related: string[];
  home?: HomeFieldsValue;
}
interface OpenPage { key: string; name: string; path: string; kind: PageRow['kind']; keyword: string; fields: PageFields; articles: string[] }

const KIND_LABEL: Record<PageRow['kind'], string> = { home: 'الرئيسية', landing: 'صفحة هبوط', waitlist: 'صفحة انتظار' };
const RELATED_SLOTS = 3;
const LABEL = 'block text-sm font-bold text-content-muted mb-1.5';
const articleLabel = (slug: string) => slug.replace(/-/g, ' ');

export default function SitePagesEditor({ githubCode = null, lastPublishAt = null }: { githubCode?: BlogGitHubCode | null; lastPublishAt?: string | null } = {}): React.JSX.Element {
  const [pages, setPages] = useState<PageRow[]>([]);
  const [writesAllowed, setWritesAllowed] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [open, setOpen] = useState<OpenPage | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [busy, setBusy] = useState<'open' | 'save' | 'preview' | 'publish' | null>(null);
  const [notice, setNotice] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  // GitHub refused to open a page: its code. A refused key read by the screen counts too.
  const [pageProblem, setPageProblem] = useState<BlogGitHubCode | null>(null);
  const problem = pageProblem ?? (githubCode === 'BLOG-GH-AUTH' ? githubCode : null);
  const blocked = problem === 'BLOG-GH-AUTH';

  const call = useCallback(async (url: string, init: RequestInit = {}) => {
    const headers = { ...(await getAuthHeader()), ...(init.body ? { 'Content-Type': 'application/json' } : {}) };
    return fetch(url, { ...init, headers });
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await call('/api/admin/site-pages');
        if (!alive) return;
        if (!res.ok) { setNotice({ message: await extractErrorMessage(res, 'تعذر تحميل الصفحات'), type: 'error' }); return; }
        const data = await res.json();
        setPages(Array.isArray(data?.pages) ? data.pages : []);
        setWritesAllowed(data?.writesAllowed !== false);
      } catch {
        if (alive) setNotice({ message: 'تعذر تحميل الصفحات', type: 'error' });
      } finally {
        if (alive) setIsLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [call]);

  const openPage = async (key: string) => {
    setBusy('open');
    setNotice(null);
    try {
      const res = await call(`/api/admin/site-pages/${key}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (isBlogGitHubCode(data?.code)) setPageProblem(data.code);
        else setNotice({ message: typeof data?.error === 'string' && data.error ? data.error : 'تعذر فتح الصفحة', type: 'error' });
        return;
      }
      setPageProblem(null);
      setOpen(await res.json());
      setProblems([]);
      setPreviewHtml(null);
    } catch {
      setNotice({ message: 'تعذر فتح الصفحة', type: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const setField = (patch: Partial<PageFields>) => setOpen((p) => (p ? { ...p, fields: { ...p.fields, ...patch } } : p));
  const setRow = <K extends 'sections' | 'faq'>(list: K, index: number, patch: Partial<PageFields[K][number]>) =>
    setOpen((p) => (p ? { ...p, fields: { ...p.fields, [list]: p.fields[list].map((row, i) => (i === index ? { ...row, ...patch } : row)) } } : p));
  const setRelated = (index: number, slug: string) => {
    if (!open) return;
    const next = Array.from({ length: RELATED_SLOTS }, (_, i) => (i === index ? slug : open.fields.related[i] ?? ''));
    setField({ related: next.filter(Boolean) });
  };

  const preview = async () => {
    if (!open) return;
    setBusy('preview');
    try {
      const res = await call(`/api/admin/site-pages/${open.key}/preview`, { method: 'POST', body: JSON.stringify(open.fields) });
      if (!res.ok) { setNotice({ message: await extractErrorMessage(res, 'تعذرت المعاينة'), type: 'error' }); return; }
      const data = await res.json();
      setPreviewHtml(typeof data?.html === 'string' ? data.html : null);
      setProblems(Array.isArray(data?.problems) ? data.problems : []);
      setNotice(null);
    } catch {
      setNotice({ message: 'تعذرت المعاينة', type: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!open) return;
    setBusy('save');
    try {
      const res = await call(`/api/admin/site-pages/${open.key}`, { method: 'PUT', body: JSON.stringify(open.fields) });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const refused = Array.isArray(data?.problems) ? data.problems as string[] : [];
        setProblems(refused);
        setNotice({ message: refused.length ? 'ما انحفظت الصفحة: صحّح الملاحظات تحت ثم احفظ' : (typeof data?.error === 'string' && data.error) || 'تعذر الحفظ', type: 'error' });
        return;
      }
      setProblems([]);
      setNotice({ message: `انحفظت «${open.name}». تنزل على الموقع مع النشر الجاي، أو اضغط «انشر الآن».`, type: 'success' });
      setOpen(null);
    } catch {
      setNotice({ message: 'تعذر الحفظ', type: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const publishNow = async () => {
    setBusy('publish');
    try {
      const res = await call('/api/admin/blog/publish-now', { method: 'POST' });
      setNotice(res.ok ? { message: 'بدأ النشر: التعديلات المحفوظة تنزل خلال دقائق', type: 'success' } : { message: await extractErrorMessage(res, 'تعذر بدء النشر'), type: 'error' });
    } catch {
      setNotice({ message: 'تعذر بدء النشر', type: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const noticeBox = notice && (
    <div role="alert" className={`flex items-center gap-3 rounded-2xl px-5 py-4 text-sm font-bold text-white ${notice.type === 'success' ? 'bg-success' : 'bg-danger'}`}>
      {notice.type === 'success' ? <CheckCircle size={20} /> : <XCircle size={20} />}
      {notice.message}
    </div>
  );
  const stagingNote = !writesAllowed && (
    <p className="rounded-2xl border border-border bg-surface-muted px-5 py-4 text-sm font-bold text-content-muted">
      الحفظ والنشر من الموقع الأساسي فقط (www.seentech.io). هنا تقدر تفتح الصفحات وتجرّب المعاينة والفحوص.
    </p>
  );

  if (open) {
    const { fields } = open;
    return (
      <div className="space-y-6" data-testid="site-page-form">
        {noticeBox}
        <header>
          <h2 className="text-3xl font-black text-content">تعديل: {open.name}</h2>
          <p className="text-content-muted font-bold text-sm mt-1">{KIND_LABEL[open.kind]}</p>
        </header>
        {stagingNote}
        <Card className="p-6 main-720:p-8 space-y-6">
          <dl className="grid grid-cols-1 main-720:grid-cols-3 gap-4 rounded-2xl bg-surface-muted p-5 text-sm" data-testid="site-page-fixed">
            <div><dt className="font-bold text-content-muted">الرابط</dt><dd className="font-bold text-content break-all" dir="rtl">{open.path}</dd></div>
            <div><dt className="font-bold text-content-muted">نوع الصفحة</dt><dd className="font-bold text-content">{KIND_LABEL[open.kind]}</dd></div>
            <div><dt className="font-bold text-content-muted">الكلمة المستهدفة</dt><dd className="font-bold text-content">{open.keyword}</dd></div>
            <p className="main-720:col-span-3 text-content-muted">هذي الثلاثة ما تتعدّل من الشاشة: تغيير الرابط يكسر الروابط وفهرسة قوقل.</p>
          </dl>

          <div className="grid grid-cols-1 gap-5">
            <div>
              <label htmlFor="site-page-title" className={LABEL}>العنوان (يظهر في قوقل وفي تبويب المتصفح)</label>
              <input id="site-page-title" type="text" className={FIELD_CLASS} value={fields.title} onChange={(e) => setField({ title: e.target.value })} />
            </div>
            <div>
              <label htmlFor="site-page-description" className={LABEL}>الوصف (يظهر تحت العنوان في قوقل)</label>
              <textarea id="site-page-description" className={FIELD_CLASS} rows={3} value={fields.description} onChange={(e) => setField({ description: e.target.value })} />
            </div>
            <div>
              <label htmlFor="site-page-h1" className={LABEL}>العنوان الرئيسي في الصفحة (H1)</label>
              <input id="site-page-h1" type="text" className={FIELD_CLASS} value={fields.h1} onChange={(e) => setField({ h1: e.target.value })} />
            </div>
            <div>
              <label htmlFor="site-page-intro" className={LABEL}>المقدمة</label>
              <textarea id="site-page-intro" className={FIELD_CLASS} rows={4} value={fields.intro} onChange={(e) => setField({ intro: e.target.value })} />
            </div>
          </div>

          <section className="space-y-4" aria-labelledby="site-page-sections">
            <h3 id="site-page-sections" className="text-xl font-black text-content">الأقسام</h3>
            {fields.sections.map((section, i) => (
              <fieldset key={i} className="space-y-3 rounded-2xl border border-border p-5">
                <legend className="px-2 text-sm font-bold text-content-muted">القسم {i + 1}</legend>
                <div>
                  <label htmlFor={`site-page-section-${i}-heading`} className={LABEL}>عنوان القسم</label>
                  <input id={`site-page-section-${i}-heading`} type="text" className={FIELD_CLASS} value={section.heading} onChange={(e) => setRow('sections', i, { heading: e.target.value })} />
                </div>
                {/* The home page's first three sections are points, each a title and a text. */}
                {fields.home && i < fields.home.points.length ? (
                  <HomeSectionPoints index={i} value={fields.home} onChange={(home) => setField({ home })} />
                ) : (
                  <div>
                    <label htmlFor={`site-page-section-${i}-body`} className={LABEL}>نص القسم</label>
                    <textarea id={`site-page-section-${i}-body`} className={FIELD_CLASS} rows={7} value={section.body} onChange={(e) => setRow('sections', i, { body: e.target.value })} />
                  </div>
                )}
              </fieldset>
            ))}
          </section>

          {fields.home && <HomePageFields value={fields.home} onChange={(home) => setField({ home })} />}

          <section className="space-y-4" aria-labelledby="site-page-faq">
            <h3 id="site-page-faq" className="text-xl font-black text-content">الأسئلة الشائعة</h3>
            {fields.faq.map((item, i) => (
              <fieldset key={i} className="space-y-3 rounded-2xl border border-border p-5">
                <legend className="px-2 text-sm font-bold text-content-muted">السؤال {i + 1}</legend>
                <div>
                  <label htmlFor={`site-page-faq-${i}-q`} className={LABEL}>السؤال</label>
                  <input id={`site-page-faq-${i}-q`} type="text" className={FIELD_CLASS} value={item.q} onChange={(e) => setRow('faq', i, { q: e.target.value })} />
                </div>
                <div>
                  <label htmlFor={`site-page-faq-${i}-a`} className={LABEL}>الجواب</label>
                  <textarea id={`site-page-faq-${i}-a`} className={FIELD_CLASS} rows={3} value={item.a} onChange={(e) => setRow('faq', i, { a: e.target.value })} />
                </div>
              </fieldset>
            ))}
          </section>

          {open.kind !== 'home' && (
            <section className="space-y-4" aria-labelledby="site-page-related">
              <h3 id="site-page-related" className="text-xl font-black text-content">المقالات القريبة</h3>
              <div className="grid grid-cols-1 main-720:grid-cols-3 gap-4">
                {Array.from({ length: RELATED_SLOTS }, (_, i) => (
                  <div key={i}>
                    <label htmlFor={`site-page-related-${i}`} className={LABEL}>المقالة {i + 1}</label>
                    <select id={`site-page-related-${i}`} className={FIELD_CLASS} value={fields.related[i] ?? ''} onChange={(e) => setRelated(i, e.target.value)}>
                      <option value="">بدون</option>
                      {open.articles.map((slug) => <option key={slug} value={slug}>{articleLabel(slug)}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              <p className="text-sm text-content-muted">المقالة المجدولة تظهر في الصفحة بعد تاريخ نشرها.</p>
            </section>
          )}

          {problems.length > 0 && (
            <div role="alert" data-testid="site-page-problems" className="rounded-2xl border border-danger/40 bg-danger/5 p-5 space-y-2">
              <p className="text-sm font-black text-danger">الصفحة ما تنحفظ بهذا الشكل:</p>
              <ul className="list-disc ps-5 space-y-1 text-sm font-bold text-content">
                {problems.map((problem) => <li key={problem}>{problem}</li>)}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-6">
            <Button type="button" variant="secondary" loading={busy === 'preview'} disabled={busy !== null} onClick={() => void preview()}>معاينة</Button>
            <Button type="button" variant="primary" loading={busy === 'save'} disabled={busy !== null || !writesAllowed || blocked} onClick={() => void save()}>حفظ التعديلات</Button>
            <Button type="button" variant="ghost" disabled={busy !== null} onClick={() => { setOpen(null); setNotice(null); }}>إلغاء</Button>
          </div>

          {previewHtml !== null && (
            <div className="space-y-2">
              <p className="text-sm font-bold text-content-muted">معاينة</p>
              <div className="rounded-2xl border border-border overflow-hidden">
                <iframe title="معاينة الصفحة" srcDoc={previewHtml} className="w-full h-[70vh]" />
              </div>
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8" data-testid="site-pages-list">
      {noticeBox}
      <header className="flex flex-col main-720:flex-row justify-between items-start main-720:items-center gap-6">
        <div>
          <h2 className="text-3xl font-black text-content flex items-center gap-3">
            <FileText className="text-brand" size={32} />
            صفحات الموقع
          </h2>
          <p className="text-content-muted font-bold text-sm mt-1">الرئيسية وصفحات الهبوط الست — تعديل النصوص فقط</p>
        </div>
        {/* A saved page goes up with the blog's sweep (15 minutes); this builds now. */}
        <div className="flex flex-col gap-1">
          <Button type="button" variant="secondary" disabled={busy !== null || !writesAllowed || blocked} onClick={() => void publishNow()}>
            {busy === 'publish' ? 'جارٍ النشر…' : 'انشر الآن'}
          </Button>
          <LastPublishLine at={lastPublishAt} />
        </div>
      </header>
      {stagingNote}
      {problem && <div className="rounded-3xl border border-border bg-surface"><BlogGitHubProblem code={problem} /></div>}
      <div className="bg-surface rounded-3xl border border-border shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-sm text-content-muted font-bold">...جارٍ التحميل</div>
        ) : (
          <ul className="divide-y divide-border">
            {pages.map((page) => (
              <li key={page.key} className="flex flex-col main-640:flex-row main-640:items-center justify-between gap-3 px-6 main-720:px-8 py-5">
                <div className="min-w-0">
                  <p className="font-black text-content">{page.name}</p>
                  <p className="text-sm text-content-muted break-all">{page.path} · {KIND_LABEL[page.kind]}</p>
                </div>
                <Button type="button" variant="secondary" size="sm" disabled={busy !== null} onClick={() => void openPage(page.key)} aria-label={`تعديل ${page.name}`}>
                  <Pencil size={16} />
                  تعديل
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
