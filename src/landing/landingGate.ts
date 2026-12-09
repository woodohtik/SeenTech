import { useEffect } from 'react';

/**
 * The home page's content is written into index.html at build time
 * (scripts/site/viteHomePlugin.ts), inside #root, and index.html is every
 * route's file. <html data-app> says whether the page or the app shows (the
 * CSS is in index.html): assets/landing-gate.js decides before the first
 * paint, and React keeps it right from then on -- LandingPage shows the page
 * while it is mounted, and AppContent marks the app once it knows this is
 * not a visitor on "/". So a visitor sees the page at once and it never
 * blinks, and someone signed in stays on the loading screen until their own
 * screen is ready.
 *
 * While the app shows, the page is not in the document at all: it waits in
 * a <template>, where its ids and labels (#name, #phone, «رقم الجوال») cannot
 * be mistaken for the app's own, and nothing in it loads.
 */
const STORE_ID = 'seen-landing-store';
const store = () => document.getElementById(STORE_ID) as HTMLTemplateElement | null;

/** The page, on screen or put away; null when index.html has none. */
export const landingNode = (): HTMLElement | null =>
  document.getElementById('seen-landing') ?? store()?.content.querySelector<HTMLElement>('#seen-landing') ?? null;

function putAway(node: HTMLElement): void {
  let holder = store();
  if (!holder) {
    holder = document.createElement('template');
    holder.id = STORE_ID;
    document.body.appendChild(holder);
  }
  holder.content.appendChild(node);
}

/** Before React takes #root: the page leaves it, so React's first render does not remove it. */
export function keepLanding(root: HTMLElement): void {
  const node = landingNode();
  if (!node) return;
  if (document.documentElement.hasAttribute('data-app')) putAway(node);
  else if (node.parentElement === root) root.before(node);
}

export function showApp(): void {
  document.documentElement.setAttribute('data-app', '');
  const node = document.getElementById('seen-landing');
  if (node) putAway(node);
}

export function showLanding(): void {
  const node = landingNode();
  if (node && !document.contains(node)) {
    const root = document.getElementById('root');
    if (root) root.before(node); else document.body.prepend(node);
  }
  // Opened on /login (scripts/site/loginPage.ts): the tab still says «تسجيل الدخول»; the page carries its own title.
  if (node?.dataset.title) document.title = node.dataset.title;
  document.documentElement.removeAttribute('data-app');
}

/** AppContent: once it is known that this screen is the app's, the home page is hidden. */
export function useAppShown(isApp: boolean): void {
  useEffect(() => { if (isApp) showApp(); });
}
