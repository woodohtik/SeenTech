/**
 * Starting a guided tour from anywhere (the assistant, buttons) is only an
 * event; the tour itself (OnboardingTour + driver.js) listens for it. Kept
 * apart so callers do not pull the tour and driver.js into their own chunk
 * (seen-performance-first-open-login-task.md Phase 2).
 */
export const TARGETED_TOUR_EVENT = 'start_targeted_tour';

export function startTargetedTour(topic: string) {
  window.dispatchEvent(new CustomEvent(TARGETED_TOUR_EVENT, { detail: { topic } }));
}

/**
 * A guide is on the screen now -- the old tour (driver.js marks the page while it runs), or «دليل أول طلب»
 * (seen-first-order-guide-task.md, FirstOrderGuide marks it): help clips stay away from it.
 */
export function isTourRunning(): boolean {
  return typeof document !== 'undefined' && (document.body.classList.contains('driver-active') || document.body.hasAttribute('data-guide-running'));
}
