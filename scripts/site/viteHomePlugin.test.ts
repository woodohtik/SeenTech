// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { renderSitePages } from './buildPages';
import { BANNED_PHRASES } from './pageContent';
import { SITE_PAGES } from './clusterLinks';
import { SITE_PRICE_SAR } from './sitePrice';
import { HOME_MARKER, injectHome } from './viteHomePlugin';

// seen-seo-home-landing-pages-task.md, phase 3: what a search engine gets
// from "/" before any JavaScript -- the repo's own index.html with the repo's
// own content/pages/home.md written into it, as the build does.
let html = '';
let doc: Document;
let home: Awaited<ReturnType<typeof renderSitePages>>['home'];
beforeAll(async () => {
  ({ home } = await renderSitePages('content/pages', 'content/blog', new Date('2026-12-07T00:00:00Z')));
  html = injectHome(readFileSync('index.html', 'utf8'), home);
  doc = new DOMParser().parseFromString(html, 'text/html');
});

describe('index.html with the home page written into it', () => {
  test('one H1 with the new text, inside #root, and before the app\'s script', () => {
    const h1 = doc.querySelectorAll('h1');
    expect(h1).toHaveLength(1);
    expect(h1[0].textContent).toBe(home.page.h1);
    expect(h1[0].closest('#root')).not.toBeNull();
    expect(html.indexOf('<h1')).toBeLessThan(html.indexOf('<script type="module"'));
    expect(html).not.toContain(HOME_MARKER);
    expect(html).not.toContain('seen-static-desc');
  });

  test('the four sections and the five questions are there as text', () => {
    const landing = doc.getElementById('seen-landing')!;
    const h2 = [...landing.querySelectorAll('section.sec:not(#demo):not(#faq) h2')].map((h) => h.textContent);
    expect(h2).toEqual(home.page.sections.map((s) => s.heading));
    expect(h2).toHaveLength(4);
    const questions = [...landing.querySelectorAll('#faq details summary')].map((q) => q.textContent);
    expect(questions).toEqual(home.page.faq.map((f) => f.q));
    expect(questions).toHaveLength(5);
    expect(landing.querySelector('#faq details .a')!.textContent).toBe(home.page.faq[0].a);
  });

  test('the head: the new title and description, the canonical, Open Graph', () => {
    expect(doc.title).toBe(home.page.title);
    expect(doc.querySelector('meta[name=description]')!.getAttribute('content')).toBe(home.page.description);
    expect(doc.querySelector('link[rel=canonical]')!.getAttribute('href')).toBe('https://www.seentech.io/');
    expect(doc.querySelector('meta[property="og:title"]')!.getAttribute('content')).toBe(home.page.title);
    expect(doc.querySelector('meta[property="og:description"]')!.getAttribute('content')).toBe(home.page.description);
    expect(doc.querySelector('meta[property="og:image"]')!.getAttribute('content')).toBe('https://www.seentech.io/site-og/home.png');
  });

  test('Organization, SoftwareApplication and FAQPage parse, with the price and the shown answers', () => {
    const data = [...doc.head.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent!));
    expect(data.map((d) => d['@type'])).toEqual(['Organization', 'SoftwareApplication', 'FAQPage']);
    expect(JSON.stringify(data[1])).toContain(String(SITE_PRICE_SAR));
    expect(JSON.stringify(data[1])).not.toMatch(/aggregateRating|review/i);
    const faq = data[2].mainEntity as { name: string; acceptedAnswer: { text: string } }[];
    expect(faq.map((q) => q.name)).toEqual(home.page.faq.map((f) => f.q));
    const shown = [...doc.querySelectorAll('#faq details .a')].map((a) => a.textContent);
    expect(faq.map((q) => q.acceptedAnswer.text)).toEqual(shown);
  });

  test('links: «ابدأ الآن» to the sign-up screen, the blog and the six pages in the footer, and into the sections', () => {
    const landing = doc.getElementById('seen-landing')!;
    const hrefs = (sel: string) => [...landing.querySelectorAll(sel)].map((a) => a.getAttribute('href'));
    expect(hrefs('a[data-track^="cta_"]')).toEqual(Array(3).fill('/login?view=register'));
    const footer = hrefs('footer a');
    expect(footer).toContain('/blog/');
    for (const page of Object.values(SITE_PAGES).filter((p) => p.kind !== 'home')) expect(footer).toContain(page.path);
    const inText = hrefs('.sec-body a[data-page], #faq .a a[data-page]').map((h) => decodeURI(h!));
    for (const key of ['mens', 'zatca', 'riyadh', 'jeddah'] as const) expect(inText).toContain(SITE_PAGES[key].path);
    // A static page is a real page load: the app's router has no such route. The app's own screens go through it.
    for (const a of landing.querySelectorAll('footer a[href^="/"]:not([href^="/privacy"]):not([href^="/terms"]):not([href^="/partner/"])')) expect(a.hasAttribute('data-page')).toBe(true);
    expect(landing.querySelector('footer a[href="/partner/login"]')!.hasAttribute('data-page')).toBe(false);
  });

  // seen-landing-restore-design-task.md, phase 1: the gift alone, beside sign-in.
  test("the partners' programme: a gift with no text beside sign-in at every width, no link in the menu, one in the footer", () => {
    const landing = doc.getElementById('seen-landing')!;
    const partner = landing.querySelectorAll('.nav-cta a[href="/partner/login"]');
    expect(partner).toHaveLength(1);
    expect(partner[0].textContent!.trim()).toBe('');
    expect(partner[0].getAttribute('aria-label')).toBe('برنامج الشركاء');
    expect(partner[0].getAttribute('title')).toBe('برنامج الشركاء');
    expect(partner[0].querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(partner[0].nextElementSibling!.getAttribute('href')).toBe('/login');
    expect(landing.querySelector('.nav-links a[href="/partner/login"]')).toBeNull();
    const inFooter = [...landing.querySelectorAll('footer a[href="/partner/login"]')];
    expect(inFooter.map((a) => a.textContent)).toEqual(['برنامج الشركاء']);
    // One size, 44 by 44, stated once: no width has its own.
    const css = landing.querySelector('style')!.textContent!;
    expect(css.match(/\.btn-partner\{[^}]*\}/g)).toEqual(['.btn-partner{width:44px;height:44px;padding:0;justify-content:center}']);
    expect(css).not.toContain('partner-label');
  });

  test('the old claims went with the old text, and nothing loads while the page is hidden', () => {
    const landing = doc.getElementById('seen-landing')!;
    for (const phrase of [...BANNED_PHRASES, 'معتمد من زاتكا', 'على مدار الساعة', 'نسخ احتياطي تلقائي']) expect(landing.textContent).not.toContain(phrase);
    expect(landing.querySelector('iframe')).toBeNull();
    const video = landing.querySelector('video')!;
    expect(video.hasAttribute('autoplay')).toBe(false);
    expect(video.getAttribute('preload')).toBe('none');
    for (const img of landing.querySelectorAll('img')) expect(img.getAttribute('loading')).toBe('lazy');
    expect(landing.querySelector('link[href*="fonts.googleapis"]')).toBeNull();
    // The page's own scripts are files (script-src 'self'): none inline in it.
    expect(landing.querySelector('script')).toBeNull();
  });

  test('its CSS is all under .seen-landing, so the app is not touched', () => {
    const css = doc.querySelector('#seen-landing > style')!.textContent!;
    const selectors = css.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').replace(/@media[^{]+\{/g, '').split('}').map((r) => r.split('{')[0].trim()).filter(Boolean);
    expect(selectors.length).toBeGreaterThan(100);
    for (const group of selectors) for (const sel of group.split(',')) expect(sel.trim(), group).toMatch(/^\.seen-landing\b/);
  });

  test('the gate: the page shows unless <html data-app>, and then the splash does', () => {
    expect(html).toContain('html[data-app] #seen-landing{display:none}');
    expect(html).toContain('html:not([data-app]) #root>:not(#seen-landing){display:none}');
    expect(doc.head.querySelector('script[src="/assets/landing-gate.js"]')).not.toBeNull();
    // The form's sender is in the page from its first bytes, not added once the app has started.
    expect(doc.head.querySelector('script[src="/assets/lead-form.js"]')!.hasAttribute('defer')).toBe(true);
    expect(doc.querySelector('#root > #seen-splash')).not.toBeNull();
  });

  test('an index.html that lost its place for the page fails the build, by name', () => {
    expect(() => injectHome('<html><head><title>x</title></head></html>', home)).toThrow(/index\.html/);
  });
});

describe('assets/landing-gate.js', () => {
  const source = readFileSync('public/assets/landing-gate.js', 'utf8');
  const run = (address: string, stored: Record<string, string> = {}) => {
    window.history.pushState(null, '', address);
    localStorage.clear();
    for (const [k, v] of Object.entries(stored)) localStorage.setItem(k, v);
    document.documentElement.removeAttribute('data-app');
    // The script runs once per page; here one document serves every case, so
    // what it asks to do "when the page is parsed" is kept for this run only.
    whenParsed = [];
    const listen = vi.spyOn(document, 'addEventListener').mockImplementation((type: string, fn: unknown) => { if (type === 'DOMContentLoaded') whenParsed.push(fn as () => void); });
    new Function(source)();
    listen.mockRestore();
    return document.documentElement.hasAttribute('data-app');
  };
  let whenParsed: (() => void)[] = [];
  test('a referral link: the code is on the sign-up buttons before the app starts; anything else is not', () => {
    const buttons = () => {
      document.body.innerHTML = '<div id="seen-landing"><a id="a" href="/login?view=register">ابدأ</a><a id="b" href="/login">دخول</a></div><a id="c" href="/login?view=register">خارج الصفحة</a>';
      whenParsed.forEach((fn) => fn());
      return ['a', 'b', 'c'].map((id) => document.getElementById(id)!.getAttribute('href'));
    };
    run('/?ref=s0e0001');
    expect(buttons()).toEqual(['/login?view=register&ref=S0E0001', '/login', '/login?view=register']);
    for (const bad of ['/?ref=%22%3E%3Cscript%3E', '/?ref=S0E00012', '/?ref=X0E0001', '/?ref=%E0%A4%A', '/']) {
      run(bad);
      expect(buttons(), bad).toEqual(['/login?view=register', '/login', '/login?view=register']);
    }
  });

  test('a visitor on "/" sees the home page, with a referral code too', () => {
    expect(run('/')).toBe(false);
    expect(run('/?ref=ABC123')).toBe(false);
    expect(run('/', { theme: 'dark', 'landing-lang': 'ar' })).toBe(false);
  });
  test('someone signed in never sees it, nor does any other address or a sign-in coming back', () => {
    expect(run('/', { 'sb-abcdefgh-auth-token': '{}' })).toBe(true);
    expect(run('/login')).toBe(true);
    expect(run('/sales')).toBe(true);
    expect(run('/?code=xyz')).toBe(true);
    expect(run('/#access_token=xyz&refresh_token=abc')).toBe(true);
  });
});
