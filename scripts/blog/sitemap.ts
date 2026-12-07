export interface SitemapUrl {
  url: string;
  lastmod?: string;
}

export function buildSitemapXml(urls: SitemapUrl[]): string {
  const entries = urls
    .map(({ url, lastmod }) => `  <url><loc>${url}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>`;
}

/**
 * The AI crawlers robots.txt names (seen-aeo-ai-search-task.md, phase 1; the
 * founder's default: all allowed, search and training). Each token is the one
 * its company documents (checked 7 December 2026: OpenAI's bots page,
 * Anthropic's and Apple's support articles, Perplexity's and Google's crawler
 * docs). Two lists, so training can be closed later without touching search.
 */
export const AI_CRAWLERS = {
  // Search indexes and pages fetched when a user asks.
  search: ['OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User'],
  // Model training (Google-Extended and Applebot-Extended are control tokens, not crawlers).
  training: ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended'],
} as const;

const group = (comment: string, names: readonly string[]) => `# ${comment}\n${names.map((n) => `User-agent: ${n}`).join('\n')}\nAllow: /\n`;

// A non-production build (staging, local) must never invite crawling --
// it isn't the canonical copy of this content and shouldn't compete with
// (or get indexed ahead of) the real production pages.
export function buildRobotsTxt(sitemapUrl: string, allowIndexing: boolean): string {
  if (!allowIndexing) {
    return `User-agent: *
Disallow: /
`;
  }
  return [
    'User-agent: *\nAllow: /\n',
    group('AI search and answers', AI_CRAWLERS.search),
    group('AI model training', AI_CRAWLERS.training),
    `Sitemap: ${sitemapUrl}\n`,
  ].join('\n');
}
