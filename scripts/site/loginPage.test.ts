// @vitest-environment jsdom
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import ar from '../../src/i18n/locales/ar.json';
import { keepLanding, landingNode, showLanding } from '../../src/landing/landingGate';
import { renderSitePages } from './buildPages';
import { SITE_PAGES } from './clusterLinks';
import { LOGIN_PAGE, loginShell, writeLoginPage } from './loginPage';
import { injectHome } from './viteHomePlugin';

// seen-geo-visibility-task.md, phase 1 item 5: /login answered with the home
// page's title, description and content (it is the app's one page). It gets
// its own: a description, and «مرحباً بك مجدداً» as its H1.
let home = '';
let login = '';
let homeH1 = '';
let homeTitle = '';
let doc: Document;
beforeAll(async () => {
  const built = await renderSitePages('content/pages', 'content/blog', new Date('2026-12-09T00:00:00Z'));
  homeH1 = built.home.page.h1;
  homeTitle = built.home.page.title;
  home = injectHome(readFileSync('index.html', 'utf8'), built.home);
  login = loginShell(home);
  doc = new DOMParser().parseFromString(login, 'text/html');
});

describe('the page /login answers with', () => {
  it('has its own description and title, and names /login as its address', () => {
    expect(LOGIN_PAGE.description).toBe('دخول أصحاب المحلات وموظفينهم إلى نظام سين لإدارة محلات الخياطة');
    expect(doc.querySelector('meta[name="description"]')!.getAttribute('content')).toBe(LOGIN_PAGE.description);
    expect(doc.querySelector('meta[property="og:description"]')!.getAttribute('content')).toBe(LOGIN_PAGE.description);
    expect(doc.title).toBe('تسجيل الدخول | سين');
    expect(doc.querySelector('meta[property="og:title"]')!.getAttribute('content')).toBe('تسجيل الدخول | سين');
    expect(doc.querySelector('link[rel="canonical"]')!.getAttribute('href')).toBe('https://www.seentech.io/login');
    expect(doc.querySelector('meta[property="og:url"]')!.getAttribute('content')).toBe('https://www.seentech.io/login');
  });

  it('has one H1, the words the login screen greets with, inside #root', () => {
    const h1 = doc.querySelectorAll('h1');
    expect(h1).toHaveLength(1);
    expect(h1[0].textContent).toBe('مرحباً بك مجدداً');
    expect(h1[0].textContent).toBe(ar.login.welcome_back);
    expect(h1[0].closest('#root')).not.toBeNull();
  });

  it('carries nothing of the home page as its own: not its sections, its form, nor its structured data', () => {
    expect(doc.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(0);
    expect(doc.querySelectorAll('section')).toHaveLength(0);
    expect(doc.querySelectorAll('form')).toHaveLength(0);
    expect(doc.getElementById('seen-landing')).toBeNull();
  });

  it('is still the app\'s page: the splash, the gate, the styles and the app\'s script are untouched', () => {
    const scripts = (html: string) => [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]).filter((s) => !s.includes('ld+json'));
    expect(scripts(login)).toEqual(scripts(home));
    expect([...doc.getElementById('root')!.children].map((c) => c.id)).toEqual(['seen-splash', 'seen-login-static']);
    const links = (html: string) => [...html.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]).filter((l) => !l.includes('canonical'));
    expect(links(login)).toEqual(links(home));
    expect(login.trimEnd().endsWith('</html>')).toBe(true);
    // Every tag the home page's file opens is closed the same number of times here.
    for (const tag of ['div', 'template', 'style', 'head', 'body']) {
      expect(login.split(`<${tag}`).length - login.split(`</${tag}>`).length, tag).toBe(home.split(`<${tag}`).length - home.split(`</${tag}>`).length);
    }
  });

  it('is not one of the site\'s pages: it is in no sitemap and no list of pages', () => {
    expect(Object.values(SITE_PAGES).map((p) => p.path)).not.toContain(LOGIN_PAGE.path);
  });

  it('a page the home page was not written into is refused, not written half-changed', () => {
    expect(() => loginShell('<html><head><title>x</title></head><body><div id="root"></div></body></html>')).toThrow(/login page cannot be written/);
  });
});

describe('whoever opens /login and then goes to the home page without a reload', () => {
  it('still gets the home page: it waits in the app\'s own <template>, whole, and comes back with its title', () => {
    const page = new DOMParser().parseFromString(login, 'text/html');
    const stored = (page.getElementById('seen-landing-store') as HTMLTemplateElement).content.querySelector('#seen-landing')!;
    expect(stored.querySelector('h1')!.textContent).toBe(homeH1);
    expect(stored.querySelectorAll('section').length).toBeGreaterThan(3);

    // The same in the page the browser runs: the gate marks the app, React takes #root, then «/» shows the home page.
    document.documentElement.innerHTML = page.documentElement.innerHTML;
    document.documentElement.setAttribute('data-app', ''); // assets/landing-gate.js, on any address but "/"
    const root = document.getElementById('root')!;
    const node = landingNode()!;
    expect(node).not.toBeNull();
    keepLanding(root);
    root.innerHTML = '<main>the app</main>'; // React's first render
    expect(document.getElementById('seen-landing')).toBeNull();
    showLanding();
    expect(document.getElementById('seen-landing')).toBe(node);
    expect(node.nextElementSibling).toBe(root);
    expect(document.querySelector('#seen-landing h1')!.textContent).toBe(homeH1);
    expect(document.documentElement.hasAttribute('data-app')).toBe(false);
    expect(document.title).toBe(homeTitle);
  });
});

describe('the build writes it beside the app\'s page', () => {
  it('dist/login.html from dist/index.html', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'seen-login-'));
    try {
      writeFileSync(path.join(dir, 'index.html'), home);
      expect(writeLoginPage(dir)).toBe(true);
      expect(readFileSync(path.join(dir, LOGIN_PAGE.file), 'utf8')).toBe(login);
      expect(readFileSync(path.join(dir, 'index.html'), 'utf8')).toBe(home);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it('a build with no app page (the blog alone, a test\'s folder) writes nothing', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'seen-login-'));
    try {
      expect(writeLoginPage(dir)).toBe(false);
      expect(existsSync(path.join(dir, LOGIN_PAGE.file))).toBe(false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('Vercel answers /login with it', () => {
  const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as { rewrites: Array<{ source: string; destination: string }> };

  it('by a rewrite of /login alone, before the rewrite that hands the app\'s addresses to index.html', () => {
    const mine = vercel.rewrites.findIndex((r) => r.source === LOGIN_PAGE.path);
    const app = vercel.rewrites.findIndex((r) => r.destination === '/index.html');
    expect(mine).toBeGreaterThan(-1);
    expect(vercel.rewrites[mine].destination).toBe(`/${LOGIN_PAGE.file}`);
    expect(mine).toBeLessThan(app);
  });
});
