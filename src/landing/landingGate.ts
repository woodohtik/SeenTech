import { useEffect } from 'react';

/**
 * The home page's content is written into index.html at build time
 * (scripts/site/viteHomePlugin.ts) and stays in the page beside the app.
 * <html data-app> says which of the two shows (the CSS is in index.html):
 * assets/landing-gate.js decides before the first paint, and React keeps it
 * right from then on -- LandingPage shows the home page while it is mounted,
 * and AppContent marks the app once it knows this is not a visitor on "/".
 * So a visitor sees the page at once and it never blinks, and someone signed
 * in stays on the loading screen until their own screen is ready.
 */
export const landingNode = (): HTMLElement | null => document.getElementById('seen-landing');

/** Before React takes #root: the page moves beside it, so React's first render does not remove it. */
export function keepLanding(root: HTMLElement): void {
  const node = landingNode();
  if (node && node.parentElement === root) root.before(node);
}

export const showApp = (): void => document.documentElement.setAttribute('data-app', '');
export const showLanding = (): void => document.documentElement.removeAttribute('data-app');

/** AppContent: once it is known that this screen is the app's, the home page is hidden. */
export function useAppShown(isApp: boolean): void {
  useEffect(() => { if (isApp) showApp(); });
}
