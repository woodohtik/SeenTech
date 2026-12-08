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
 */
export function useFittingPlan<T>(plans: readonly T[], key: string, stage: RefObject<HTMLElement | null>): T | undefined {
  const [state, setState] = useState({ key, index: 0 });
  const index = state.key === key ? Math.min(state.index, Math.max(0, plans.length - 1)) : 0;
  // After every draw, not only a new plan: another nine of the measurements (longer names) are drawn with the same plan.
  // It ends: the index only goes forward, and stops at the last plan.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- looked at after each draw, on purpose
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el || index >= plans.length - 1) return;
    if (!fitsStage(el)) setState({ key, index: index + 1 });
  });
  return plans[index];
}
