/**
 * The site's own pages and which one each blog category leads to
 * (seen-seo-home-landing-pages-task.md, phases 2 and 5). One table: the
 * article template's box, the sitemap and the page builder read it.
 *
 * The addresses are English (seen-english-urls-task.md); the names stay Arabic.
 * Each page's old Arabic address is in content/url-map.json and answers 301
 * to the one here (scripts/site/redirects.ts).
 */
export type SitePageKind = 'home' | 'landing' | 'waitlist';
export interface SitePage { path: string; name: string; kind: SitePageKind }

export const SITE_PAGES = {
  home: { path: '/', name: 'منصة سين', kind: 'home' },
  mens: { path: '/mens-tailoring-software', name: 'برنامج محل خياطة رجالي', kind: 'landing' },
  zatca: { path: '/zatca-e-invoicing', name: 'فاتورة زاتكا لمحل الخياطة', kind: 'landing' },
  riyadh: { path: '/tailoring-software-riyadh', name: 'برنامج خياط الرياض', kind: 'landing' },
  jeddah: { path: '/tailoring-software-jeddah', name: 'برنامج خياط جدة', kind: 'landing' },
  womens: { path: '/womens-tailoring-software', name: 'نظام مشغل نسائي', kind: 'landing' },
  // seen-ready-made-vertical-task.md, phase 3: opens with the activity's flip to ready.
  readyMade: { path: '/ready-made-clothing-software', name: 'برنامج محل ملابس جاهزة', kind: 'landing' },
  // seen-aeo-ai-search-task.md, phase 2: the price and the company, as text a crawler reads.
  pricing: { path: '/pricing', name: 'الأسعار', kind: 'landing' },
  about: { path: '/about', name: 'عن سين', kind: 'landing' },
} as const satisfies Record<string, SitePage>;

export type SitePageKey = keyof typeof SITE_PAGES;

/** Blog category (scripts/blog/categories.ts) -> the page its articles link to. */
export const CLUSTER_PAGE: Record<string, SitePageKey> = {
  management: 'mens', orders: 'mens', measurements: 'mens',
  'e-invoicing': 'zatca',
  software: 'home', season: 'home',
  womens: 'womens',
};

/** The box under an article's intro; empty for a category with no page. */
export function clusterBoxHtml(cluster: string): string {
  const key = CLUSTER_PAGE[cluster];
  if (!key) return '';
  const page = SITE_PAGES[key];
  return `<p class="cluster-link">تبي تشوف هذا على طلبات محلك؟ <a href="${page.path}" data-track="cluster_link">${page.name}</a></p>`;
}
