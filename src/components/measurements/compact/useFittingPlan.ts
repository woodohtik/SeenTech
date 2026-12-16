import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Whether what a stage drew is whole inside it: the stage holds no more than
 * it shows, every measurement (data-fit-item) is inside it and no wider than
 * its own box, and a name beside its field (data-fit-beside) kept the least
 * room a name needs. A stage that is not laid out (its tab is closed) fits.
 */
export function fitsStage(stage: HTMLElement): boolean {
  const r = stage.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return true;
  if (stage.scrollHeight > stage.clientHeight + 1 || stage.scrollWidth > stage.clientWidth + 1) return false;
  for (const item of stage.querySelectorAll<HTMLElement>('[data-fit-item]')) {
    const b = item.getBoundingClientRect();
    if (b.bottom > r.bottom + 0.5 || b.top < r.top - 0.5 || b.left < r.left - 0.5 || b.right > r.right + 0.5) return false;
    if (item.scrollWidth > item.clientWidth + 1) return false;
  }
  for (const name of stage.querySelectorAll<HTMLElement>('[data-fit-beside]')) {
    if (name.getBoundingClientRect().width < 72) return false;
  }
  return true;
}

/**
 * The first of `plans` (best first, each already counted to fit) that fits
 * once drawn: a long name can make a line taller than the count allowed, so
 * the page looks at what it drew and steps to the next. `key` names what the
 * plans were made for (the view, the room, the measurements): a new key starts
 * from the first plan again.
 *
 * `pagesIn`: how many pages a plan shows. Each is drawn and looked at before
 * the screen is painted (`look`: the page to draw now, null when there is
 * nothing left to look at), so a plan is kept only when all its pages fit --
 * else the pages would change under the finger that turned one. Not while one of
 * its fields is typed in: a phone's keyboard changes the room as it opens, and
 * drawing another page would take the field, and the keyboard, away.
 */
export function useFittingPlan<T>(plans: readonly T[], key: string, stage: RefObject<HTMLElement | null>, pagesIn?: (plan: T) => number): { plan: T | undefined; look: number | null } {
  const [state, setState] = useState<{ key: string; index: number; look: number | null }>({ key, index: 0, look: 0 });
  const typing = () => !!stage.current?.contains(document.activeElement);
  const now = state.key === key ? state : { key, index: 0, look: typing() ? null : 0 };
  const index = Math.min(now.index, Math.max(0, plans.length - 1));
  const plan = plans[index];
  // After every draw, not only a new plan: what is typed or marked can change a line too.
  // It ends: the plan and its page only go forward, and stop at the last plan.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- looked at after each draw, on purpose
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    // The last plan is kept whatever it draws.
    if (index >= plans.length - 1) { if (now.look !== null) setState({ key, index, look: null }); return; }
    if (!fitsStage(el)) { setState({ key, index: index + 1, look: typing() ? null : 0 }); return; }
    if (now.look === null) return;
    const pages = plan === undefined ? 1 : pagesIn?.(plan) ?? 1;
    setState({ key, index, look: now.look + 1 < pages ? now.look + 1 : null });
  });
  return { plan, look: now.look };
}
