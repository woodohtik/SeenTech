/**
 * The blog screen's article list: loading it, and what GitHub said when it
 * refused (seen-blog-github-token-task.md, phase 1). A refusal with a code is
 * kept for the card in place of «لا توجد مقالات بعد»; any other failure is
 * a toast, as before.
 */
import { useCallback, useEffect, useState } from 'react';
import { getAuthHeader } from '../AdminBlogEditor';
import type { ArticleListItem } from './BlogArticleList';
import { isBlogGitHubCode, type BlogGitHubCode } from '../../shared/blogGitHubCodes';

export function useArticleList(showToast: (message: string) => void) {
  const [articles, setArticles] = useState<ArticleListItem[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listProblem, setListProblem] = useState<BlogGitHubCode | null>(null);

  const loadArticles = useCallback(async () => {
    setIsLoadingList(true);
    try {
      const authHeader = await getAuthHeader();
      const res = await fetch('/api/admin/blog/articles', { headers: authHeader });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (isBlogGitHubCode(data?.code)) {
          setListProblem(data.code);
          setArticles([]);
        } else {
          showToast(typeof data?.error === 'string' && data.error ? data.error : 'تعذر تحميل قائمة المقالات');
        }
        return;
      }
      const data = await res.json();
      setListProblem(null);
      setArticles(data.articles ?? []);
    } catch {
      showToast('تعذر تحميل قائمة المقالات');
    } finally {
      setIsLoadingList(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  return { articles, isLoadingList, listProblem, loadArticles };
}
