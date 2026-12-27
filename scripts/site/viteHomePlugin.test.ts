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

  test('the four sections and the questions are there as text', () => {
    const landing = doc.getElementById('seen-landing')!;
    const h2 = ['problem', 'solution', 'how', 'pricing'].map((id) => landing.querySelector(`section#${id} h2`)!.textContent);
    expect(h2).toEqual(home.page.sections.map((s) => s.heading));
    expect(h2).toHaveLength(4);
    const questions = [...landing.querySelectorAll('#faq details summary')].map((q) => q.textContent);
    expect(questions).toEqual(home.page.faq.map((f) => f.q));
    expect(questions).toHaveLength(6);
    expect(landing.querySelector('#faq details .a')!.textContent).toBe(home.page.faq[0].a);
  });

  // seen-landing-restore-design-task.md, phase 6: the SEO text is as it was,
  // read from the file a crawler gets -- no script has run on this document.
  test('the SEO text did not move with the design: the H1, the four H2 in their order, the five questions, the price, the six pages', () => {
    const landing = doc.getElementById('seen-landing')!;
    expect([...landing.querySelectorAll('h1')].map((h) => h.textContent)).toEqual(['نظام إدارة محلات الملابس والخياطة في السعودية']);
    expect(landing.querySelector('h1 .grad')!.textContent).toBe('في السعودية');
    expect(landing.querySelector('.hero .sub')!.textContent).toBe('كل طلب بمقاسه وتفصيله وموعده ومرحلته، يشوفه صاحب المحل والكاشير والخياط.');
    const h2 = [...landing.querySelectorAll('h2')].map((h) => h.textContent);
    // Eight, no more: the SEO four, and the four the old design brought back.
    expect(h2).toEqual(['وين يضيع الشغل في محل الخياطة؟', 'ايش يسوي سين في محلك؟', 'الأنشطة التجارية التي نخدمها', 'مو مجرد نظام، مبني لمحلك', 'كيف نبدأ معك؟', 'كم سعر سين؟', 'بياناتك خط أحمر', 'أسئلة شائعة']);
    expect(landing.querySelector('.midcta h2, #demo h2')).toBeNull();
    expect([...landing.querySelectorAll('#faq details summary')].slice(0, 5).map((q) => q.textContent))
      .toEqual(['هل سين مربوط بزاتكا؟', 'كيف يكون التدريب؟', 'هل أقدر أجرب قبل ما أدفع؟', 'وين تشتغلون؟', 'هل بياناتي محفوظة؟']);
    expect(landing.querySelector('#pricing .price-lead')!.textContent).toBe(home.page.sections[3].body);
    expect(landing.querySelector('#pricing .price-lead')!.textContent).toContain(`${SITE_PRICE_SAR} ريال بالسنة`);
    expect(landing.querySelector('#pricing .amount')!.textContent).toBe(`${SITE_PRICE_SAR} ريال بالسنة`);
    const links = [...landing.querySelectorAll('a[data-page]')].map((a) => decodeURI(a.getAttribute('href')!));
    for (const key of ['mens', 'zatca', 'riyadh', 'jeddah', 'womens', 'pricing', 'about'] as const) expect(links, key).toContain(SITE_PAGES[key].path);
    // Every sentence of the four sections is on the page.
    for (const section of home.page.sections) for (const line of section.body.split('\n').filter(Boolean)) {
      const sentence = line.replace(/^- \*\*.+?:\*\* /, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
      expect(landing.textContent, sentence).toContain(sentence);
    }
  });

  test('the sections the old design had are back, in the mockup\'s order, with the text of home.md', () => {
    const landing = doc.getElementById('seen-landing')!;
    const order = [...landing.querySelectorAll('main > *')].map((el) => el.id || el.className);
    expect(order).toEqual(['top', 'statbar', 'problem', 'solution', 'midcta', 'industries', 'why', 'how', 'pricing', 'security', 'demo', 'faq']);
    const h = home.page.home!;
    const text = (sel: string) => [...landing.querySelectorAll(sel)].map((el) => el.textContent!.trim());
    expect(text('.hero .eyebrow')).toEqual([h.slogan]);
    expect(text('.hero .reassure strong')).toEqual(['ضمان استرجاع 30 يوم بعد الدفع']);
    expect(text('.statcell .n')).toEqual(h.facts.map((f) => f.value));
    expect(text('.statcell .l')).toEqual(h.facts.map((f) => f.label));
    expect(text('#problem .problem-item h3')).toEqual(['ورقة المقاس تتبدل', 'الثوب ينعاد', 'الموعد محد تابعه', 'الرجوع للدفتر']);
    expect(text('#solution .card h3')).toHaveLength(6);
    expect(text('#solution .dash-cap')).toEqual([h.dashboardNote]);
    expect(text('.midcta .midcta-title')).toEqual([h.midcta]);
    expect(text('#why .f h3')).toEqual(h.why.items.map((i) => i.title));
    expect(text('#why .f p')).toEqual(h.why.items.map((i) => i.text));
    expect(text('#how .step h3')).toEqual(['تجربة 14 يوم على طلبات محلك', 'ندربك أونلاين', 'نتابع معك']);
    expect(text('#pricing .price-card li')).toEqual(h.pricing.points);
    expect(text('#pricing .first')).toEqual([h.pricing.badge]);
    expect(landing.querySelector('#pricing .fine a')!.getAttribute('href')).toBe(SITE_PAGES.pricing.path);
    expect(text('#security .badge b')).toEqual(h.security.badges.map((b) => b.title));
    expect(text('#security .badge span')).toEqual(h.security.badges.map((b) => b.text));
    expect(text('#faq .sec-head p')).toEqual([h.leads.faq]);
    // The site's one header and footer (src/site/siteChrome.ts, seen-site-chrome-unify-task.md).
    expect(text('footer .sc-copy')).toEqual(['© 2026 سين']);
    // Who is behind Seen: written from businessInfo.ts (seen-trust-compliance-task.md, phase 1).
    expect(text('footer .biz-name')).toEqual(['شركة سين تكنولوجي']);
    expect(text('footer .biz-links a')).toEqual(['سياسة الخصوصية', 'شروط الاستخدام', 'سياسة الاسترجاع', 'سياسة الكوكيز']);
    expect(text('footer .biz-links button[data-cookie-settings]')).toEqual(['إعدادات الكوكيز']);
    expect(text('.sc-links a')).toEqual(['المشكلة', 'الحل', 'لمن سين', 'كيف نبدأ', 'السعر', 'أسئلة', 'المدونة']);
    // Every link inside the page lands on something.
    for (const a of landing.querySelectorAll('a[href^="#"]')) expect(landing.querySelector(a.getAttribute('href')!), a.getAttribute('href')!).not.toBeNull();
  });

  // seen-home-order-login-polish-task.md, phase 6: the business's details are on the landing page (and under the
  // policies), no longer under the sign-in pages -- so the built page must carry them whole, from businessInfo.ts.
  test('the footer carries the business block whole: the name, the unified number, the address, the email and WhatsApp, the support hours', () => {
    expect(html).toContain('data-business-footer');
    expect(html).toContain('7055324813');
    const block = doc.querySelector('#seen-landing footer [data-business-footer]')!;
    expect(block).not.toBeNull();
    const lines = [...block.querySelectorAll('li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect([block.querySelector('.biz-name')!.textContent, ...lines]).toEqual([
      'شركة سين تكنولوجي',
      'الرقم الوطني الموحد: 7055324813',
      'العنوان الوطني: 3261 جامعة الملك عبدالعزيز 104، حي جامعة الملك عبدالعزيز، جدة 22252-7578، المملكة العربية السعودية',
      'البريد: info@seentech.io',
      'واتساب الدعم: +966539997274',
      'الدعم: عبر واتساب والبريد. نرد خلال يوم عمل واحد (الأحد إلى الخميس)',
    ]);
    expect(block.querySelector('a[href="mailto:info@seentech.io"]')).not.toBeNull();
    expect(block.querySelector('a[href="https://wa.me/966539997274"]')).not.toBeNull();
  });

  // seen-clothing-direction-task.md, phase 3: women's tailoring is open; ready-made clothes replaced the curtains card.
  // seen-ready-made-vertical-task.md, phase 3: ready-made clothes open too.
  test('the five kinds of work: three open with their pages, two coming with no link', () => {
    const landing = doc.getElementById('seen-landing')!;
    const cards = [...landing.querySelectorAll('#industries .icard')];
    expect(cards.map((c) => [c.querySelector('.ititle')!.textContent, c.querySelector('.chip')!.textContent, c.getAttribute('href') && decodeURI(c.getAttribute('href')!), c.querySelector('.icap b')?.textContent ?? null])).toEqual([
      ['خياطة رجالية', 'متاح الآن', SITE_PAGES.mens.path, 'تفاصيل البرنامج'],
      ['خياطة نسائية', 'متاح الآن', SITE_PAGES.womens.path, 'تفاصيل البرنامج'],
      ['ملابس جاهزة', 'متاح الآن', SITE_PAGES.readyMade.path, 'تفاصيل البرنامج'],
      ['محلات الأقمشة', 'قريباً', null, null],
      ['ملابس متخصصة', 'قريباً', null, null],
    ]);
    // A card that leads somewhere is a real page load; one that does not is not a link.
    expect(cards.map((c) => [c.tagName, c.hasAttribute('data-page')])).toEqual([['A', true], ['A', true], ['A', true], ['DIV', false], ['DIV', false]]);
    for (const img of landing.querySelectorAll('#industries img')) {
      expect([img.getAttribute('loading'), img.getAttribute('width'), img.getAttribute('height')]).toEqual(['lazy', '520', '340']);
      expect(readFileSync(`public${img.getAttribute('src')}`).length).toBeLessThan(80_000);
    }
  });

  test('all of its text shows without JavaScript: a block hides only under the class the script adds, and never for less motion', () => {
    const landing = doc.getElementById('seen-landing')!;
    expect(landing.classList.contains('reveal-on')).toBe(false);
    expect(landing.querySelectorAll('.reveal').length).toBeGreaterThan(12);
    const css = landing.querySelector('style')!.textContent!;
    const hiding = [...css.matchAll(/([^{}]+)\{[^{}]*opacity:0[^{}]*\}/g)].map((m) => m[1].trim()).filter((sel) => sel.includes('reveal'));
    expect(hiding).toEqual(['.seen-landing.reveal-on .reveal']);
    expect(css).toContain('@media(prefers-reduced-motion:no-preference){\n  .seen-landing.reveal-on .reveal{opacity:0');
    // Nothing of the page is hidden by an attribute but what a script shows: the form's messages and the video's button.
    expect([...landing.querySelectorAll('[hidden]')].map((el) => el.className || [...el.attributes].map((a) => a.name).find((n) => n.startsWith('data-'))))
      .toEqual(['hero-video-btn', 'lead-error', 'data-lead-busy']);
  });

  test('the improvements over the old design: a skip link, <main>, a named video button, drawings a screen reader passes', () => {
    const landing = doc.getElementById('seen-landing')!;
    const skip = landing.querySelector('a.skip')!;
    expect([skip.textContent, skip.getAttribute('href')]).toEqual(['تخطَّ إلى المحتوى', '#main']);
    expect(skip.previousElementSibling!.tagName).toBe('STYLE');
    const main = landing.querySelector('main#main')!;
    expect(main.getAttribute('tabindex')).toBe('-1');
    expect(main.querySelector('h1')).not.toBeNull();
    expect(main.querySelector('header, footer')).toBeNull();
    const button = landing.querySelector('button[data-hero-video-toggle]')!;
    expect([button.getAttribute('aria-label'), button.getAttribute('data-pause-label'), button.getAttribute('data-play-label'), button.getAttribute('type')])
      .toEqual(['إيقاف الفيديو', 'إيقاف الفيديو', 'تشغيل الفيديو', 'button']);
    expect(button.hasAttribute('hidden')).toBe(true);
    // The shop's screen is a drawing in HTML and CSS: no image, and not read out.
    const dashboard = landing.querySelector('#dashboard')!;
    expect(dashboard.getAttribute('aria-hidden')).toBe('true');
    expect(dashboard.querySelector('img, a, button')).toBeNull();
    for (const svg of landing.querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true');
    for (const n of landing.querySelectorAll('.pnum')) expect(n.getAttribute('aria-hidden')).toBe('true');
    // The top bar's targets are 44px.
    const css = landing.querySelector('style')!.textContent!;
    expect(css).toContain('.sc-burger{display:none;background:none;border:0;cursor:pointer;width:44px;height:44px');
    expect(css).toMatch(/\.sc-links a\{[^}]*min-height:44px/);
    expect(css).toMatch(/\.sc-btn\{[^}]*min-height:44px/);
    // A phone: the first kind of work across, the other four in two columns; the shop's screen in one.
    expect(css).toMatch(/@media\(max-width:640px\)\{[^@]*\.seen-landing \.ind\{grid-template-columns:1fr 1fr;gap:12px\}\.seen-landing \.ind \.icard:first-child\{grid-column:1\/-1\}[^@]*\.seen-landing \.dm-grid\{grid-template-columns:1fr\}/);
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
    expect([...landing.querySelectorAll('a[data-track^="cta_"]')].map((a) => a.getAttribute('data-track'))).toEqual(['cta_hero', 'cta_mid', 'cta_price', 'cta_sticky']);
    expect(hrefs('a[data-track^="cta_"]')).toEqual(Array(4).fill('/login?view=register'));
    const footer = hrefs('footer a');
    expect(footer).toContain('/blog/');
    for (const page of Object.values(SITE_PAGES).filter((p) => p.kind !== 'home')) expect(footer).toContain(page.path);
    const inText = hrefs('#solution .card h3 a[data-page], #faq .a a[data-page]').map((h) => decodeURI(h!));
    for (const key of ['mens', 'zatca', 'riyadh', 'jeddah'] as const) expect(inText).toContain(SITE_PAGES[key].path);
    // A static page is a real page load: the app's router has no such route. The app's own screens go through it.
    for (const a of landing.querySelectorAll('footer a[href^="/"]:not([href^="/privacy"]):not([href^="/terms"]):not([href^="/refund"]):not([href^="/cookies"]):not([href^="/partner/"])')) expect(a.hasAttribute('data-page')).toBe(true);
    expect(landing.querySelector('footer a[href="/partner/login"]')!.hasAttribute('data-page')).toBe(false);
  });

  // seen-landing-restore-design-task.md, phase 1: the gift alone, beside sign-in.
  test("the partners' programme: a gift with no text beside sign-in at every width, no link in the menu, one in the footer", () => {
    const landing = doc.getElementById('seen-landing')!;
    const partner = landing.querySelectorAll('.sc-cta a[href="/partner/login"]');
    expect(partner).toHaveLength(1);
    expect(partner[0].textContent!.trim()).toBe('');
    expect(partner[0].getAttribute('aria-label')).toBe('برنامج الشركاء');
    expect(partner[0].getAttribute('title')).toBe('برنامج الشركاء');
    expect(partner[0].querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(partner[0].nextElementSibling!.getAttribute('href')).toBe('/login');
    expect(landing.querySelector('.sc-links a[href="/partner/login"]')).toBeNull();
    const inFooter = [...landing.querySelectorAll('footer a[href="/partner/login"]')];
    expect(inFooter.map((a) => a.textContent)).toEqual(['برنامج الشركاء']);
    // One size, 44 by 44, stated once: no width has its own.
    const css = landing.querySelector('style')!.textContent!;
    expect(css.match(/\.sc-partner\{[^}]*\}/g)).toEqual(['.sc-partner{width:44px;height:44px;padding:0;justify-content:center}']);
    expect(css).not.toContain('partner-label');
  });

  test('the old design is back and the old claims are not: none in the page, in home.md, or in the template\'s own text', () => {
    const landing = doc.getElementById('seen-landing')!;
    const sources = ['content/pages/home.md', 'scripts/site/templates/homePage.ts', 'scripts/site/templates/homeParts.ts', 'scripts/site/templates/landingCss.ts'];
    const texts: Array<[string, string]> = [['the built page', landing.innerHTML], ...sources.map((file): [string, string] => [file, readFileSync(file, 'utf8')])];
    for (const phrase of [...BANNED_PHRASES, 'معتمد من زاتكا', 'على مدار الساعة', 'نسخ احتياطي', '24/7', 'متوافق مع PDPL', 'تشفير كامل', 'متوافق مع زاتكا', 'جاهز لزاتكا', 'seen.sa', 'سين لتقنية المعلومات']) {
      for (const [where, text] of texts) expect(text, `«${phrase}» in ${where}`).not.toContain(phrase);
    }
    // The old page's four figures («+60%» …) had no source: no percentage is on the page.
    const shown = landing.cloneNode(true) as HTMLElement;
    shown.querySelector('style')!.remove();
    expect(shown.textContent).not.toMatch(/\d\s*[%٪]|[%٪]\s*\d/);
    // The company is in Jeddah: the footer does not say Riyadh (a link to the Riyadh page is not an address).
    expect(landing.querySelector('footer .biz')!.textContent).not.toContain('الرياض');
    expect(landing.querySelector('footer .biz')!.textContent).toContain('جدة 22252-7578');
    // No English version came back with the old design.
    expect(landing.querySelector('[lang="en"], .lang-en, .lang-ar, [data-lang], #langToggle')).toBeNull();
    expect(shown.textContent).not.toMatch(/English/i);
  });

  // seen-landing-restore-design-task.md, phase 4: the text the old design
  // brought back reads at 4.5 to 1 (its «01» numbers and the shop's screen's labels did not).
  test('the colours of the text that came back reach 4.5 to 1 on their backgrounds', () => {
    const css = doc.querySelector('#seen-landing > style')!.textContent!;
    const token = (name: string) => new RegExp(`--${name}:(#[0-9a-fA-F]{3,6})`).exec(css)![1];
    const colour = (rule: string) => {
      const at = css.indexOf(`${rule}{`);
      if (at < 0) throw new Error(`no rule ${rule}`);
      const declarations = css.slice(at + rule.length + 1, css.indexOf('}', at)).split(';').map((d) => d.split(':'));
      return declarations.find(([property]) => property === 'color')![1];
    };
    const hex = (value: string) => { const v = value.startsWith('var(') ? token(value.slice(6, -1)) : value; return v.length === 4 ? `#${[...v.slice(1)].map((c) => c + c).join('')}` : v; };
    const luminance = (value: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex(value).slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    const pairs: Array<[what: string, text: string, background: string]> = [
      ['the «01» numbers', colour('.seen-landing .problem-item .pnum'), '#ffffff'],
      ["a kind of work's line", colour('.seen-landing .icard .icap'), '#ffffff'],
      ['its link', colour('.seen-landing .icard .icap b'), '#ffffff'],
      ['«قريباً»', colour('.seen-landing .icard .chip'), '#ffffff'],
      ['«متاح الآن»', '#ffffff', 'var(--brand)'],
      ['grey text on the tinted sections', 'var(--gray)', 'var(--surface-2)'],
      ["the shop's screen: its address", colour('.seen-landing .dm-url'), '#ffffff'],
      ["the shop's screen: LIVE", colour('.seen-landing .dm-live'), '#FDE3E3'],
      ["the shop's screen: a figure's label", colour('.seen-landing .dm-kpi span'), '#ffffff'],
      ["the shop's screen: today's label", colour('.seen-landing .dm-kpi.on span'), '#EAF6FC'],
      ["the shop's screen: the chart's title", colour('.seen-landing .dm-chart > span'), '#ffffff'],
      ["the shop's screen: an invoice", colour('.seen-landing .dm-row span'), '#ffffff'],
      ["the shop's screen: paid", colour('.seen-landing .dm-row em'), '#ffffff'],
      ["the shop's screen: being made", colour('.seen-landing .dm-row em.open'), '#ffffff'],
      ["the shop's screen: all orders", colour('.seen-landing .dm-all'), '#EAF6FC'],
      ["the shop's screen: the new order", colour('.seen-landing .dm-toast'), 'var(--brand)'],
      ['the price card: its small line', colour('.seen-landing .price-card .fine'), '#ffffff'],
      ['the price card: its badge', colour('.seen-landing .price-card .first'), 'var(--sky-soft)'],
      ["the footer's pages", colour('.sc-foot-pages a'), '#08202f'],
      ["the footer's last line", colour('.sc-copy'), '#08202f'],
    ];
    for (const [what, text, background] of pairs) expect(ratio(text, background), `${what}: ${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
  });

  test('nothing loads while the page is hidden', () => {
    const landing = doc.getElementById('seen-landing')!;
    expect(landing.querySelector('iframe')).toBeNull();
    const video = landing.querySelector('video')!;
    expect(video.hasAttribute('autoplay')).toBe(false);
    expect(video.getAttribute('preload')).toBe('none');
    for (const img of landing.querySelectorAll('img')) expect(img.getAttribute('loading')).toBe('lazy');
    expect(landing.querySelector('link[href*="fonts.googleapis"]')).toBeNull();
    // The page's own scripts are files (script-src 'self'): none inline in it.
    expect(landing.querySelector('script')).toBeNull();
  });

  // The site's header and footer bring their own rules, each under its own names (.sc-, and the static
  // pages' storage notice .seen-consent), which the app does not use either.
  test('its CSS is all under .seen-landing, so the app is not touched', () => {
    const css = doc.querySelector('#seen-landing > style')!.textContent!;
    const selectors = css.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').replace(/@media[^{]+\{/g, '').split('}').map((r) => r.split('{')[0].trim()).filter(Boolean);
    expect(selectors.length).toBeGreaterThan(100);
    for (const group of selectors) for (const sel of group.split(',')) expect(sel.trim(), group).toMatch(/^(\.seen-landing\b|\.sc-|\.seen-consent\b)/);
    expect(selectors.filter((g) => g.startsWith('.seen-landing')).length).toBeGreaterThan(100);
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
