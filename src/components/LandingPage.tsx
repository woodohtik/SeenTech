import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import ConsentBanner from './public/ConsentBanner';
import { Navigate, useNavigate } from 'react-router-dom';
import { isUpdateAvailable, onUpdateAvailable, applyPendingUpdate } from '../lib/pwaUpdate';
import { captureReferralCode } from '../lib/referralCode';
import { landingNode, showApp, showLanding } from '../landing/landingGate';
import { startReveal, startVideoButton } from '../landing/reveal';

/**
 * Where a landing page link goes (seen-referral-program-fix-unify-task.md):
 * only this site ("//x" and "/\x" resolve to another one); a register link
 * carries the kept referral code; a link to a static page (the blog, the
 * site's pages) is a real page load, and the rest go through the app's router.
 */
export function resolveLandingNavigation(raw: string, hard: boolean, origin: string, ref: string | null): { kind: 'none' | 'router' | 'page'; path: string } {
  let url: URL;
  try { url = new URL(raw, origin); } catch { return { kind: 'none', path: '' }; }
  if (url.origin !== origin) return { kind: 'none', path: '' };
  if (ref && url.searchParams.get('view') === 'register' && !url.searchParams.has('ref')) url.searchParams.set('ref', ref);
  return { kind: hard ? 'page' : 'router', path: url.pathname + url.search + url.hash };
}

/**
 * The home page for a visitor (seen-seo-home-landing-pages-task.md, phase 3).
 * Its content is not rendered here: the build wrote it into index.html
 * (content/pages/home.md, scripts/site/templates/homePage.ts), so it is on
 * screen before any JavaScript and search engines read it. This component
 * shows it while mounted and gives it its behaviour: links through the app's
 * router, the menu button, the video and its pause button, and the blocks
 * that fade in as they are reached (src/landing/reveal.ts; every block is
 * visible without it). What must work from the first bytes,
 * before this component exists, is in index.html itself: the «احجز عرضاً»
 * form's sender (assets/lead-form.js) and a referral link's code on the
 * sign-up buttons (assets/landing-gate.js).
 */
export default function LandingPage() {
  const navigate = useNavigate();
  const node = landingNode();

  // App.tsx only ever mounts this component for an unauthenticated visitor
  // (the "/" route's else-branch) -- there's no cashier session or in-progress
  // sale here to protect, so unlike the rest of the app it's safe to apply a
  // pending update immediately instead of waiting for a banner click.
  useEffect(() => {
    if (isUpdateAvailable()) {
      applyPendingUpdate();
      return;
    }
    return onUpdateAvailable(() => applyPendingUpdate());
  }, []);

  // Keep ?ref= the moment the page opens (lib/referralCode.ts).
  useEffect(() => { captureReferralCode(); }, []);

  useEffect(() => {
    if (!node) return;
    showLanding();
    // The video is not in the page's first download (it is every route's file).
    const video = node.querySelector<HTMLVideoElement>('video[data-hero-video]');
    const lessMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (video && !lessMotion) void video.play?.()?.catch(() => {});
    // Whoever watches a video that plays by itself can stop it.
    const stopVideoButton = lessMotion ? () => {} : startVideoButton(node, video);
    const stopReveal = startReveal(node);
    const nav = node.querySelector('#nav');
    const burger = node.querySelector('#burger');
    const menu = (open: boolean) => {
      nav?.classList.toggle('open', open);
      burger?.setAttribute('aria-expanded', String(open));
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.closest('#burger')) { menu(!nav?.classList.contains('open')); return; }
      const link = target.closest('a');
      const href = link?.getAttribute('href');
      if (!link || !href) return;
      if (link.closest('.nav-links')) menu(false);
      if (href.startsWith('#')) {
        event.preventDefault();
        if (href === '#top') window.scrollTo({ top: 0, behavior: 'smooth' });
        else {
          const to = node.querySelector<HTMLElement>(href);
          to?.scrollIntoView({ behavior: lessMotion ? 'auto' : 'smooth', block: 'start' });
          // «تخطَّ إلى المحتوى»: the keyboard goes with the screen.
          if (link.classList.contains('skip')) to?.focus({ preventScroll: true });
        }
        return;
      }
      // A static page, a new tab, or another site: the browser's own navigation.
      if (!href.startsWith('/') || link.hasAttribute('data-page') || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      // seen-fields-categories-referral-task.md #5 -- the kept referral code
      // goes onto the «ابدأ الآن» register link, so Login.tsx can record it.
      const go = resolveLandingNavigation(href, false, window.location.origin, captureReferralCode());
      event.preventDefault();
      if (go.kind === 'router') navigate(go.path);
    };
    node.addEventListener('click', onClick);
    return () => {
      node.removeEventListener('click', onClick);
      menu(false);
      stopReveal();
      stopVideoButton();
      video?.pause?.();
      showApp();
    };
  }, [node, navigate]);

  // An index.html without the page in it (never built that way): the sign-in screen.
  // The storage notice sits on the page itself: the landing is not inside React's root.
  return node ? createPortal(<ConsentBanner />, document.body) : <Navigate to="/login" replace />;
}
