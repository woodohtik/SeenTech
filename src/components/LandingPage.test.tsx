// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import LandingPage from './LandingPage';

// Visitors here are never authenticated (App.tsx only renders this component
// in the unauthenticated branch of its root route), so there is no
// in-progress sale to protect -- unlike the rest of the app, it's safe to
// auto-apply a pending update instead of waiting for a banner click.
let updateListener: (() => void) | null = null;
const mocks = vi.hoisted(() => ({
  isUpdateAvailable: vi.fn(() => false),
  applyPendingUpdate: vi.fn(),
  navigate: vi.fn(),
  referral: vi.fn((): string | null => null),
}));

vi.mock('../lib/referralCode', () => ({ captureReferralCode: mocks.referral }));

vi.mock('../lib/pwaUpdate', () => ({
  isUpdateAvailable: mocks.isUpdateAvailable,
  applyPendingUpdate: mocks.applyPendingUpdate,
  onUpdateAvailable: (listener: () => void) => {
    updateListener = listener;
    return () => { updateListener = null; };
  },
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  Navigate: ({ to }: { to: string }) => <div data-testid="redirect" data-to={to} />,
}));

// The page as the build writes it into index.html (scripts/site/templates/homePage.ts), in short.
// Its top bar is the site's one header (src/site/siteChrome.ts); its menu button works through /assets/site-nav.js.
const PAGE = `<div id="seen-landing"><a class="skip" href="#main">تخطَّ إلى المحتوى</a><header class="sc-head" data-site-header><nav class="sc-nav"><div class="sc-links"><a href="#s1">المشكلة</a><a href="/blog/" data-page>المدونة</a></div>
<button class="sc-burger" data-sc-burger type="button" aria-expanded="false"></button></nav></header>
<video data-hero-video></video><button data-hero-video-toggle data-pause-label="إيقاف الفيديو" data-play-label="تشغيل الفيديو" aria-label="إيقاف الفيديو" hidden></button>
<main id="main" tabindex="-1"><div class="reveal" id="block"></div></main>
<a id="start" href="/login?view=register">ابدأ الآن</a><a id="privacy" href="/privacy">سياسة الخصوصية</a>
<a id="page" data-page href="/tailoring-software-riyadh">الرياض</a><a id="mail" href="mailto:info@seentech.io">mail</a>
<section id="s1"></section><form id="leadForm" data-lead-kind="landing_demo"></form></div>`;
const html = document.documentElement;
/** Clicks, and says whether the page's own handler took the click (jsdom itself cannot navigate, so it is stopped after). */
const click = (selector: string, init: MouseEventInit = {}) => {
  let taken = false;
  const after = (e: Event) => { taken = e.defaultPrevented; e.preventDefault(); };
  document.addEventListener('click', after, { once: true });
  document.querySelector(selector)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }));
  return { defaultPrevented: taken };
};
const video = { play: vi.fn(() => Promise.resolve()), pause: vi.fn() };

beforeEach(() => {
  cleanup();
  mocks.isUpdateAvailable.mockReturnValue(false);
  mocks.applyPendingUpdate.mockClear();
  mocks.navigate.mockClear();
  mocks.referral.mockReturnValue(null);
  updateListener = null;
  document.body.innerHTML = PAGE;
  html.setAttribute('data-app', '');
  Element.prototype.scrollIntoView = vi.fn();
  video.play.mockClear();
  video.pause.mockClear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  HTMLMediaElement.prototype.play = video.play;
  HTMLMediaElement.prototype.pause = video.pause;
});

// seen-seo-home-landing-pages-task.md, phase 3: no iframe -- the page is
// already in index.html, and this component shows it and gives it its behaviour.
describe('LandingPage shows the page that is already in index.html', () => {
  test('it renders nothing of its own (no iframe), shows the page while mounted and hides it after', () => {
    const { container, unmount } = render(<LandingPage />);
    expect(container.innerHTML).toBe('');
    expect(document.querySelector('iframe')).toBeNull();
    expect(html.hasAttribute('data-app')).toBe(false);
    const node = document.getElementById('seen-landing')!;
    unmount();
    expect(html.hasAttribute('data-app')).toBe(true);
    // Hidden means out of the document: the app's own #phone or «رقم الجوال» is never this page's.
    expect(document.getElementById('seen-landing')).toBeNull();
    expect(document.querySelector('#leadForm')).toBeNull();
    // Shown again, it is the same page (its form still bound, its text as it was).
    render(<LandingPage />);
    expect(document.getElementById('seen-landing')).toBe(node);
    expect(html.hasAttribute('data-app')).toBe(false);
  });

  test('the video starts when the page is shown, not before, and stops when it is hidden', () => {
    expect(video.play).not.toHaveBeenCalled();
    const { unmount } = render(<LandingPage />);
    expect(video.play).toHaveBeenCalledTimes(1);
    unmount();
    expect(video.pause).toHaveBeenCalled();
  });

  test('«ابدأ الآن» opens the sign-up screen through the router, with the kept referral code', () => {
    mocks.referral.mockReturnValue('S4D5F40');
    render(<LandingPage />);
    expect(click('#start').defaultPrevented).toBe(true);
    expect(mocks.navigate).toHaveBeenCalledWith('/login?view=register&ref=S4D5F40');
    click('#privacy');
    expect(mocks.navigate).toHaveBeenLastCalledWith('/privacy');
  });

  test('a static page, a new tab and a mail link are left to the browser', () => {
    render(<LandingPage />);
    expect(click('#page').defaultPrevented).toBe(false);
    expect(click('.sc-links a[data-page]').defaultPrevented).toBe(false);
    expect(click('#mail').defaultPrevented).toBe(false);
    expect(click('#start', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  test('the menu button opens the menu, and a link in it closes it and scrolls to its section', () => {
    // index.html loads the menu's script in its head, as every static page does (no script in the page: the CSP).
    new Function(readFileSync('public/assets/site-nav.js', 'utf8'))();
    render(<LandingPage />);
    const nav = document.querySelector('.sc-nav')!;
    click('[data-sc-burger]');
    expect(nav.classList.contains('open')).toBe(true);
    expect(document.querySelector('[data-sc-burger]')!.getAttribute('aria-expanded')).toBe('true');
    expect(click('.sc-links a[href="#s1"]').defaultPrevented).toBe(true);
    expect(nav.classList.contains('open')).toBe(false);
    expect(document.querySelector('#s1')!.scrollIntoView).toHaveBeenCalled();
  });

  test('leaving the page closes a menu left open, so the app does not find it open on the way back', () => {
    const { unmount } = render(<LandingPage />);
    const nav = document.querySelector('.sc-nav')!;
    const button = nav.querySelector('[data-sc-burger]')!;
    nav.classList.add('open');
    button.setAttribute('aria-expanded', 'true');
    unmount();
    expect(nav.classList.contains('open')).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  // seen-landing-restore-design-task.md, phases 3 and 4.
  test('the video has a button to stop it, shown while the page is, and less motion means no video and no button', () => {
    const button = () => document.querySelector<HTMLButtonElement>('[data-hero-video-toggle]')!;
    const { unmount } = render(<LandingPage />);
    expect(button().hidden).toBe(false);
    button().click();
    expect(video.pause).toHaveBeenCalledTimes(1);
    expect(button().getAttribute('aria-label')).toBe('تشغيل الفيديو');
    const kept = button();
    unmount();
    expect(kept.hidden).toBe(true);
    video.play.mockClear();
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    render(<LandingPage />);
    expect(video.play).not.toHaveBeenCalled();
    expect(button().hidden).toBe(true);
    expect(document.getElementById('seen-landing')!.classList.contains('reveal-on')).toBe(false);
  });

  test('blocks fade in only while the page is shown: the class that hides them goes with it', () => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
    const { unmount } = render(<LandingPage />);
    const node = document.getElementById('seen-landing')!;
    expect(node.classList.contains('reveal-on')).toBe(true);
    unmount();
    expect(node.classList.contains('reveal-on')).toBe(false);
    vi.unstubAllGlobals();
  });

  test('«تخطَّ إلى المحتوى» scrolls to the content and takes the keyboard there', () => {
    render(<LandingPage />);
    const main = document.querySelector<HTMLElement>('#main')!;
    expect(click('a.skip').defaultPrevented).toBe(true);
    expect(main.scrollIntoView).toHaveBeenCalled();
    expect(document.activeElement).toBe(main);
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  test('an index.html without the page in it goes to the sign-in screen', () => {
    document.body.innerHTML = '';
    const { getByTestId } = render(<LandingPage />);
    expect(getByTestId('redirect').getAttribute('data-to')).toBe('/login');
  });
});

describe('LandingPage auto-update', () => {
  test('applies a pending update immediately if one is already available on mount', () => {
    mocks.isUpdateAvailable.mockReturnValue(true);
    render(<LandingPage />);
    expect(mocks.applyPendingUpdate).toHaveBeenCalledTimes(1);
  });

  test('applies the update as soon as one becomes available while mounted', () => {
    render(<LandingPage />);
    expect(mocks.applyPendingUpdate).not.toHaveBeenCalled();
    updateListener?.();
    expect(mocks.applyPendingUpdate).toHaveBeenCalledTimes(1);
  });

  test('never applies anything when no update is available', () => {
    render(<LandingPage />);
    expect(mocks.applyPendingUpdate).not.toHaveBeenCalled();
  });
});

// seen-referral-program-fix-unify-task.md, phase 1: the landing page's
// buttons (target="_parent") are real page loads that now carry ?ref=, and
// nothing leaves the site.
describe('resolveLandingNavigation', () => {
  const O = 'https://seentech.io';
  test('a register button carries the kept code, as a real page load', async () => {
    const { resolveLandingNavigation } = await import('./LandingPage');
    expect(resolveLandingNavigation('/login?view=register', true, O, 'S4D5F40')).toEqual({ kind: 'page', path: '/login?view=register&ref=S4D5F40' });
  });
  test('an in-app link goes through the router; another page is left alone', async () => {
    const { resolveLandingNavigation } = await import('./LandingPage');
    expect(resolveLandingNavigation('/pricing', false, O, 'S4D5F40')).toEqual({ kind: 'router', path: '/pricing' });
    expect(resolveLandingNavigation('/blog/x#top', true, O, 'S4D5F40')).toEqual({ kind: 'page', path: '/blog/x#top' });
  });
  test('a code already on the link is kept as it is', async () => {
    const { resolveLandingNavigation } = await import('./LandingPage');
    expect(resolveLandingNavigation('/login?view=register&ref=P13672C', true, O, 'S4D5F40').path).toBe('/login?view=register&ref=P13672C');
  });
  test('nothing that resolves to another site', async () => {
    const { resolveLandingNavigation } = await import('./LandingPage');
    for (const p of ['//evil.example/x', '/\\evil.example', 'https://evil.example/']) {
      expect(resolveLandingNavigation(p, true, O, null)).toEqual({ kind: 'none', path: '' });
    }
  });
});
