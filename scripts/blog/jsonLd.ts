import type { LoadedArticle } from './frontmatter';
import type { FaqItem } from './parseArticleSections';
import { SITE_ORIGIN } from './siteOrigin';
import { getCategory } from './categories';
import { SITE_PAGES } from '../site/clusterLinks';

/** Who writes the blog, and the page that says who that is («عن سين», scripts/site/clusterLinks.ts). */
export const BLOG_AUTHOR = { name: 'فريق محتوى سين', path: SITE_PAGES.about.path } as const;

/** The home page, the blog, the article's category, the article. */
export function buildArticleBreadcrumbJsonLd(article: LoadedArticle): object {
  const category = getCategory(article.frontmatter.cluster);
  const items = [
    { name: 'الرئيسية', item: `${SITE_ORIGIN}/` },
    { name: 'المدونة', item: `${SITE_ORIGIN}/blog/` },
    ...(category ? [{ name: category.label, item: `${SITE_ORIGIN}/blog/category/${category.slug}` }] : []),
    { name: article.frontmatter.title, item: article.canonicalUrl },
  ];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, ...it })),
  };
}

export function buildArticleJsonLd(article: LoadedArticle): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.frontmatter.title,
    description: article.frontmatter.metaDescription,
    mainEntityOfPage: article.canonicalUrl,
    datePublished: article.frontmatter.publishDate,
    dateModified: article.frontmatter.updatedDate ?? article.frontmatter.publishDate,
    inLanguage: 'ar-SA',
    image: `${SITE_ORIGIN}/blog/og/${article.slug}.png`,
    // seen-aeo-ai-search-task.md, phase 3: the writer, with the page that says who that is.
    author: {
      '@type': 'Organization',
      name: BLOG_AUTHOR.name,
      url: `${SITE_ORIGIN}${BLOG_AUTHOR.path}`,
    },
    publisher: {
      '@type': 'Organization',
      name: 'سين',
      url: SITE_ORIGIN,
    },
  };
}

export function buildFaqJsonLd(faq: FaqItem[]): object | null {
  if (faq.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(item => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answerHtml,
      },
    })),
  };
}
