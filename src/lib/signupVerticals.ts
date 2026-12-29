import type { Vertical } from '../types/expansion';

/**
 * The activities a new shop is offered (seen-clothing-direction-task.md, phase 2): Seen is for clothing shops,
 * made to measure and ready-made. Furniture (curtains and upholstery) stays an active activity -- the shops on it
 * keep working and the super admin reads it -- but the sign-up and setup screens no longer offer it.
 */
export const NOT_OFFERED_TO_NEW_SHOPS: readonly string[] = ['furniture'];

/** The list without what is not offered; `current` (a shop already on it) stays, so its own screen still names it. */
export function offeredVerticals<V extends Pick<Vertical, 'key'>>(list: readonly V[], current?: string | null): V[] {
  return list.filter((v) => !NOT_OFFERED_TO_NEW_SHOPS.includes(v.key) || v.key === current);
}
