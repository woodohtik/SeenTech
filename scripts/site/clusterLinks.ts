/**
 * The site's own pages and which one each blog category leads to
 * (seen-seo-home-landing-pages-task.md, phases 2 and 5). One table: the
 * article template's box, the sitemap and the page builder read it.
 */
export type SitePageKind = 'home' | 'landing' | 'waitlist';
export interface SitePage { path: string; name: string; kind: SitePageKind }

export const SITE_PAGES = {
  home: { path: '/', name: 'منصة سين', kind: 'home' },
  mens: { path: '/برنامج-محل-خياطة-رجالي', name: 'برنامج محل خياطة رجالي', kind: 'landing' },
  zatca: { path: '/فاتورة-زاتكا-لمحل-الخياطة', name: 'فاتورة زاتكا لمحل الخياطة', kind: 'landing' },
  riyadh: { path: '/برنامج-خياط-الرياض', name: 'برنامج خياط الرياض', kind: 'landing' },
  jeddah: { path: '/برنامج-خياط-جدة', name: 'برنامج خياط جدة', kind: 'landing' },
  womens: { path: '/نظام-مشغل-نسائي', name: 'نظام مشغل نسائي', kind: 'waitlist' },
  curtains: { path: '/برنامج-ستائر-وتنجيد', name: 'برنامج ستائر وتنجيد', kind: 'waitlist' },
  // seen-aeo-ai-search-task.md, phase 2: the price and the company, as text a crawler reads.
  pricing: { path: '/الأسعار', name: 'الأسعار', kind: 'landing' },
  about: { path: '/عن-سين', name: 'عن سين', kind: 'landing' },
} as const satisfies Record<string, SitePage>;

export type SitePageKey = keyof typeof SITE_PAGES;

/** Blog category (scripts/blog/categories.ts) -> the page its articles link to. */
export const CLUSTER_PAGE: Record<string, SitePageKey> = {
  management: 'mens', orders: 'mens', measurements: 'mens',
  'e-invoicing': 'zatca',
  software: 'home', season: 'home',
  womens: 'womens',
  curtains: 'curtains',
};

/** The box under an article's intro; empty for a category with no page. */
export function clusterBoxHtml(cluster: string): string {
  const key = CLUSTER_PAGE[cluster];
  if (!key) return '';
  const page = SITE_PAGES[key];
  return `<p class="cluster-link">تبي تشوف هذا على طلبات محلك؟ <a href="${page.path}" data-track="cluster_link">${page.name}</a></p>`;
}
