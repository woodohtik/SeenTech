import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { SITE_PAGES, type SitePageKind } from './clusterLinks';
import { checkHome, homeFields, parseHome, serializeHome, type HomeLanding } from './homeContent';
import { OTHER_ALLOWED_AMOUNTS, SITE_PRICE_SAR } from './sitePrice';
import { WAITLIST_INTEREST } from '../../src/server/leads';

/**
 * The site's seven pages as content files (seen-seo-home-landing-pages-task.md,
 * phase 1): content/pages/<name>.md -- a YAML head (address, title,
 * description, H1, questions, related articles) and a body of «## » sections.
 * The build, and the pages screen on saving, refuse a page that breaks a rule
 * (checkSitePage).
 */
export interface SiteFaq { q: string; a: string; cta?: boolean }
export interface SiteSection { heading: string; body: string }
export interface SiteForm { kind: string; heading: string; success: string; consent: string; interests: Record<string, string> }
export interface SitePageContent {
  file: string; path: string; kind: SitePageKind; keyword: string;
  title: string; description: string; h1: string;
  subtitle?: string; intro?: string; cta: string; price?: number;
  /** The activity «ابدأ الآن» signs up (`?vertical=`), e.g. womens_tailoring (seen-clothing-direction-task.md). */
  signupVertical?: string;
  source?: { label: string; url: string };
  form?: SiteForm;
  /** The home page's own fields (scripts/site/homeContent.ts); no other page has them. */
  home?: HomeLanding;
  faq: SiteFaq[]; related: string[]; sections: SiteSection[];
}

/**
 * Never on a page (the tasks' rules and acceptance criteria). The second line
 * is what the old landing page claimed (seen-landing-restore-design-task.md):
 * its design is back, these words are not.
 */
export const BANNED_PHRASES = [
  'معتمد من زاتكا', 'على مدار الساعة', 'نسخ احتياطي',
  '24/7', 'متوافق مع PDPL', 'تشفير كامل', 'متوافق مع زاتكا', 'جاهز لزاتكا', '+10 ساعات', '+60%', '+30%', '+20%', 'seen.sa', 'سين لتقنية المعلومات',
];

const refuseCode = () => { throw new Error('front matter must be YAML; code front matter is not accepted'); };
const NO_CODE_ENGINES = { js: refuseCode, javascript: refuseCode, coffee: refuseCode, coffeescript: refuseCode };
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function splitSections(body: string): SiteSection[] {
  const sections: SiteSection[] = [];
  for (const line of body.split(/\r?\n/)) {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) sections.push({ heading: h[1], body: '' });
    else if (sections.length) sections[sections.length - 1].body += `${line}\n`;
    else if (line.trim()) throw new Error('text before the first «## » section: put it in "intro"');
  }
  return sections.map((s) => ({ heading: s.heading, body: s.body.trim() }));
}

export function parseSitePage(file: string, raw: string): SitePageContent {
  const { data, content } = matter(raw, { engines: NO_CODE_ENGINES });
  const page: SitePageContent = {
    file, path: str(data.path), kind: str(data.kind) as SitePageKind, keyword: str(data.keyword),
    title: str(data.title), description: str(data.description), h1: str(data.h1), cta: str(data.cta),
    faq: (Array.isArray(data.faq) ? data.faq : []).map((f: Record<string, unknown>) => ({ q: str(f?.q), a: str(f?.a), ...(f?.cta === true ? { cta: true } : {}) })),
    related: (Array.isArray(data.related) ? data.related : []).map(str),
    sections: splitSections(content),
  };
  if (str(data.subtitle)) page.subtitle = str(data.subtitle);
  if (str(data.intro)) page.intro = str(data.intro);
  if (typeof data.price === 'number') page.price = data.price;
  if (/^[a-z_]{2,40}$/.test(str(data.signup_vertical))) page.signupVertical = str(data.signup_vertical);
  if (data.source && typeof data.source === 'object') page.source = { label: str(data.source.label), url: str(data.source.url) };
  const home = parseHome(data);
  if (home) page.home = home;
  if (data.form && typeof data.form === 'object') {
    const f = data.form as Record<string, unknown>;
    const interests = (f.interests && typeof f.interests === 'object' ? f.interests : {}) as Record<string, unknown>;
    page.form = {
      kind: str(f.kind), heading: str(f.heading), success: str(f.success), consent: str(f.consent),
      interests: Object.fromEntries(Object.entries(interests).map(([k, v]) => [k, str(v)])),
    };
  }
  return page;
}

export function serializeSitePage(p: SitePageContent): string {
  const head: Record<string, unknown> = { path: p.path, kind: p.kind, keyword: p.keyword, title: p.title, description: p.description, h1: p.h1 };
  if (p.subtitle) head.subtitle = p.subtitle;
  if (p.intro) head.intro = p.intro;
  head.cta = p.cta;
  if (p.price !== undefined) head.price = p.price;
  if (p.signupVertical) head.signup_vertical = p.signupVertical;
  if (p.home) Object.assign(head, serializeHome(p.home));
  if (p.source) head.source = p.source;
  if (p.form) head.form = p.form;
  head.faq = p.faq.map((f) => ({ q: f.q, a: f.a, ...(f.cta ? { cta: true } : {}) }));
  head.related = p.related;
  const body = p.sections.map((s) => `## ${s.heading}\n\n${s.body.trim()}`).join('\n\n');
  return matter.stringify(`${body}\n`, head);
}

/** Every piece of text a visitor reads on the page. */
export function pageTexts(p: SitePageContent): string[] {
  return [
    p.title, p.description, p.h1, p.subtitle ?? '', p.intro ?? '', p.cta,
    ...p.sections.flatMap((s) => [s.heading, s.body]),
    ...p.faq.flatMap((f) => [f.q, f.a]),
    ...(p.form ? [p.form.heading, p.form.success, p.form.consent, ...Object.values(p.form.interests)] : []),
    p.source?.label ?? '',
    ...(p.home ? homeFields(p.home).map(([, text]) => text) : []),
  ];
}

/** The rules a page must keep; an empty list means it may be built. */
export function checkSitePage(p: SitePageContent, articleSlugs: ReadonlySet<string>): string[] {
  const problems: string[] = [];
  const known = Object.values(SITE_PAGES).find((s) => s.path === p.path);
  if (!known) problems.push(`path "${p.path}" is not one of the site's pages`);
  else {
    if (known.kind !== p.kind) problems.push(`kind "${p.kind}" should be "${known.kind}"`);
    const expected = p.path === '/' ? 'home.md' : `${p.path.slice(1)}.md`;
    if (p.file !== expected) problems.push(`path "${p.path}" belongs in ${expected}`);
  }
  for (const field of ['title', 'description', 'h1', 'keyword', 'cta'] as const) if (!p[field]?.trim()) problems.push(`missing "${field}"`);
  const texts = pageTexts(p);
  if ([p.intro ?? '', p.subtitle ?? '', ...p.sections.map((s) => s.body), ...p.faq.map((f) => f.a)].some((t) => /^#\s|<h1[\s>]/im.test(t))) {
    problems.push('more than one H1: the text holds a second level-1 heading');
  }
  if (p.sections.some((s) => !s.heading || !s.body)) problems.push('a section without a heading or without text');
  if (p.faq.some((f) => !f.q || !f.a)) problems.push('a question without its text or its answer');
  for (const phrase of BANNED_PHRASES) if (texts.some((t) => t.includes(phrase))) problems.push(`«${phrase}» may not be written on a page`);
  for (const slug of p.related) if (!articleSlugs.has(slug)) problems.push(`related article "${slug}" has no article in content/blog`);
  if (p.price !== undefined && p.price !== SITE_PRICE_SAR) problems.push(`price ${p.price} is not the approved price (${SITE_PRICE_SAR})`);
  for (const t of texts) {
    for (const m of t.matchAll(/(\d[\d,]*)\s*ريال/g)) {
      if (m[1] !== String(SITE_PRICE_SAR) && !OTHER_ALLOWED_AMOUNTS.includes(m[1])) problems.push(`"${m[1]} ريال" is not the approved price (${SITE_PRICE_SAR})`);
    }
  }
  if (p.kind === 'waitlist') {
    const allowed = p.form ? (WAITLIST_INTEREST as Record<string, readonly string[]>)[p.form.kind] : undefined;
    if (!p.form || !allowed) problems.push('a waiting page needs its form (kind: waitlist_womens)');
    else {
      if (Object.keys(p.form.interests).sort().join() !== [...allowed].sort().join()) problems.push(`form interests must be exactly: ${allowed.join(', ')}`);
      if (!p.form.heading || !p.form.success || !p.form.consent) problems.push('form needs heading, success and consent');
    }
  } else if (p.form) problems.push('only a waiting page has a form');
  if (p.source && !/^https:\/\//.test(p.source.url)) problems.push('source url must start with https://');
  if (p.kind === 'home') problems.push(...checkHome(p.home, p.sections));
  else if (p.home) problems.push('only the home page has the home fields (slogan, facts, industries, why, security, pricing)');
  return problems;
}

export function articleSlugs(blogDir: string): Set<string> {
  return new Set(readdirSync(blogDir).filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md').map((f) => f.replace(/\.md$/, '')));
}

/** Reads content/pages; throws, naming the file, on a broken rule or a missing page. */
export function loadSitePages(pagesDir: string, blogDir: string): SitePageContent[] {
  const slugs = existsSync(blogDir) ? articleSlugs(blogDir) : new Set<string>();
  const pages = readdirSync(pagesDir).filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md').map((file) => {
    let page: SitePageContent;
    try { page = parseSitePage(file, readFileSync(path.join(pagesDir, file), 'utf8')); } catch (e) { throw new Error(`${file}: ${(e as Error).message}`); }
    const problems = checkSitePage(page, slugs);
    if (problems.length) throw new Error(`${file}: ${problems.join('; ')}`);
    return page;
  });
  for (const known of Object.values(SITE_PAGES)) if (!pages.some((p) => p.path === known.path)) throw new Error(`content/pages has no file for ${known.path}`);
  return pages;
}
