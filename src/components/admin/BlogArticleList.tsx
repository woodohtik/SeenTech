/**
 * The list of articles in the blog screen (moved from AdminBlogEditor.tsx as it
 * was: seen-blog-github-token-task.md, before its own changes).
 *
 * seen-blog-github-token-task.md: when GitHub refuses, the reason and the fix
 * in place of «لا توجد مقالات بعد», which is said only for a list that did
 * load empty; with a refused key, «مقالة جديدة» and «انشر الآن» are off, so
 * nobody writes a whole article that cannot be saved. The last successful
 * publish is under «انشر الآن».
 */
import React from 'react';
import { FileText, Pencil, Trash2, Plus, Clock, BadgeCheck } from 'lucide-react';
import { Button } from '../ui/Button';
import { BlogGitHubProblem, LastPublishLine } from './BlogGitHubNotice';
import type { BlogGitHubCode } from '../../shared/blogGitHubCodes';

export interface ArticleListItem {
  slug: string;
  title: string;
  cluster: string;
  publishDate: string;
  status: 'published' | 'scheduled';
}

/** `status === 'published' ? 'منشورة' : 'مجدولة لـ <formatted publishDate>'`. */
function statusLabel(article: ArticleListItem): string {
  if (article.status === 'published') return 'منشورة';
  const formatted = new Date(article.publishDate).toLocaleString('ar');
  return `مجدولة لـ ${formatted}`;
}

interface BlogArticleListProps {
  articles: ArticleListItem[];
  isLoadingList: boolean;
  confirmingDeleteSlug: string | null;
  setConfirmingDeleteSlug: (slug: string | null) => void;
  isPublishing: boolean;
  publishNow: () => Promise<void>;
  openCreateForm: () => void;
  openEditForm: (slug: string) => void;
  handleDelete: (slug: string) => void;
  toastBanner: React.ReactNode;
  /** GitHub refused: the card in place of the list. */
  problem?: BlogGitHubCode | null;
  lastPublishAt?: string | null;
}

export default function BlogArticleList({
  articles, isLoadingList, confirmingDeleteSlug, setConfirmingDeleteSlug, isPublishing, publishNow, openCreateForm, openEditForm, handleDelete, toastBanner,
  problem = null, lastPublishAt = null,
}: BlogArticleListProps): React.JSX.Element {
  const blocked = problem === 'BLOG-GH-AUTH';
  return (
    <div className="space-y-10">
      {toastBanner}
      <header className="flex flex-col main-720:flex-row justify-between items-start main-720:items-center gap-6">
        <div>
          <h2 className="text-3xl font-black text-content flex items-center gap-3">
            <FileText className="text-brand" size={32} />
            إدارة المقالات
          </h2>
          <p className="text-content-muted font-bold text-sm mt-1">مدونة سين — إنشاء وتعديل وجدولة المقالات</p>
        </div>
        {/* Hidden while any row's delete confirmation is open: otherwise this
            button's own text ("مقالة جديدة") can collide with the confirmation
            naming an article whose title is itself just "مقالة", and it keeps
            the admin from navigating away mid-confirmation either way. */}
        {confirmingDeleteSlug === null && (
          <div className="flex flex-wrap gap-2">
            {/* The saved posts go up together with the sweep (15 minutes); this builds now. */}
            <div className="flex flex-col gap-1">
              <Button type="button" variant="secondary" onClick={() => void publishNow()} disabled={isPublishing || blocked}>
                {isPublishing ? 'جارٍ النشر…' : 'انشر الآن'}
              </Button>
              <LastPublishLine at={lastPublishAt} />
            </div>
            <Button type="button" variant="primary" onClick={openCreateForm} disabled={blocked}>
              <Plus size={18} />
              مقالة جديدة
            </Button>
          </div>
        )}
      </header>

      <div className="bg-surface rounded-3xl border border-border shadow-sm overflow-hidden">
        {isLoadingList ? (
          <div className="p-12 text-center text-sm text-content-muted font-bold">...جارٍ التحميل</div>
        ) : problem ? (
          <BlogGitHubProblem code={problem} />
        ) : articles.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <FileText className="mx-auto text-content-muted/80" size={40} />
            <p className="text-sm text-content-muted font-bold">لا توجد مقالات بعد</p>
            <Button type="button" variant="secondary" size="sm" onClick={openCreateForm}>
              <Plus size={16} />
              أنشئ أول مقالة
            </Button>
          </div>
        ) : (
          <table className="w-full text-right">
            <thead className="bg-surface-muted text-content-muted text-sm font-black uppercase border-b border-border">
              <tr>
                <th className="px-3 main-640:px-8 py-5">العنوان</th>
                <th className="px-3 main-640:px-8 py-5">الحالة</th>
                <th className="px-3 main-640:px-8 py-5 text-left">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {articles.map(article => (
                <tr key={article.slug} className="hover:bg-surface-muted/30 transition-all">
                  {confirmingDeleteSlug === article.slug ? (
                    <td colSpan={3} className="px-3 main-640:px-8 py-6">
                      <div className="flex flex-col main-640:flex-row main-640:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-black text-content text-sm">تأكيد الحذف</p>
                          <p className="text-sm text-content-muted mt-0.5 font-bold">{`هل تريد حذف "${article.title}"؟ قد تشير إليها مقالات أخرى.`}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button type="button" variant="danger" size="sm" onClick={() => handleDelete(article.slug)}>نعم، حذف</Button>
                          <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmingDeleteSlug(null)}>إلغاء</Button>
                        </div>
                      </div>
                    </td>
                  ) : (
                    <>
                      <td className="px-3 main-640:px-8 py-6 font-black text-content">{article.title}</td>
                      <td className="px-3 main-640:px-8 py-6">
                        {article.status === 'published' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-black uppercase bg-[var(--seen-success-bg)] text-success border border-success/20">
                            <BadgeCheck size={12} />
                            {statusLabel(article)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-black uppercase bg-[var(--seen-warning-bg)] text-warning border border-warning/20">
                            <Clock size={12} />
                            {statusLabel(article)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 main-640:px-8 py-6">
                        <div className="flex items-center justify-start gap-2">
                          <button
                            type="button"
                            onClick={() => openEditForm(article.slug)}
                            className="p-2 text-content-muted hover:text-brand hover:bg-brand/5 rounded-xl transition-all"
                            title="تعديل"
                          >
                            <Pencil size={18} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingDeleteSlug(article.slug)}
                            className="p-2 text-danger hover:bg-danger/5 rounded-xl transition-all"
                            title="حذف"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
