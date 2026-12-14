/**
 * The help clips and who sees them (seen-help-clips-task.md, phase 1).
 *
 * No table of permissions of its own: a section's clip takes its section's permission from
 * config/navigation.ts, a button's clip its tour step's (permission, the selling screen, the
 * element) from config/tourSteps.ts. A clip shows only where its section or button does.
 * The scenes load when asked (the first hover), never with the first page.
 */
import { NAVIGATION_CONFIG, navLabelKey } from '../../config/navigation';
import { TOUR_STEPS } from '../../config/tourSteps';
import { newOrderPath } from '../orders/newOrderPath';
import type { ClipScene } from './clips/types';

export { clipDurationMs, clipDurationLabel } from './clips/timing';

export type ClipId = 'orders' | 'new_order' | 'customers' | 'cash';

type Source = { nav: string; tour?: never; page?: never } | { tour: string; nav?: never; page: () => string };

const CLIPS: Record<ClipId, Source & { load: () => Promise<{ default: ClipScene }> }> = {
  orders: { nav: 'orders', load: () => import('./clips/scenes/orders') },
  new_order: { tour: 'orders_new', page: () => newOrderPath('orders').split('?')[0], load: () => import('./clips/scenes/new-order') },
  customers: { nav: 'customers', load: () => import('./clips/scenes/customers') },
  cash: { nav: 'sales', load: () => import('./clips/scenes/cash') },
};

export const HELP_CLIP_IDS = Object.keys(CLIPS) as ClipId[];

export interface HelpClipInfo {
  id: ClipId;
  nav?: string;
  tour?: string;
  permission?: string;
  permissions?: string[];
  /** A clip of the selling screen: left out in a shop without it. */
  needsPos: boolean;
  /** Where it opens: the section's item, or the tour's element. */
  anchor: string;
  /** The page whose «▶ شاهد الشرح» plays it. */
  page: string;
}

export function helpClip(id: ClipId): HelpClipInfo {
  const src = CLIPS[id];
  if (src.nav) {
    const item = NAVIGATION_CONFIG.find((i) => i.id === src.nav)!;
    const modules = Array.isArray(item.module) ? item.module : item.module ? [item.module] : [];
    return { id, nav: item.id, permission: item.permission, permissions: item.permissions, needsPos: modules.length > 0 && modules.every((m) => m === 'pos'), anchor: `[data-help="${id}"]`, page: item.to };
  }
  const step = TOUR_STEPS.find((s) => s.id === src.tour)!;
  return { id, tour: step.id, permission: step.permission, needsPos: !!step.needsPos, anchor: step.element!, page: src.page!() };
}

/** The clip of a sidebar section, if it has one. */
export function navClip(navId: string): ClipId | null {
  return HELP_CLIP_IDS.find((id) => CLIPS[id].nav === navId) ?? null;
}

/** The clip a page's «▶ شاهد الشرح» plays: the page exactly, not the pages under it. */
export function clipForPath(pathname: string): ClipId | null {
  return HELP_CLIP_IDS.find((id) => helpClip(id).page === pathname) ?? null;
}

export function canSeeClip(clip: HelpClipInfo, can: (key: string) => boolean, posOn: boolean): boolean {
  if (clip.needsPos && !posOn) return false;
  if (clip.permissions) return clip.permissions.some(can);
  if (clip.permission) return can(clip.permission);
  return true;
}

/** A section's clip is named as its section is for this shop («المبيعات» / «الصندوق والفواتير»). */
export function clipTitleKey(id: ClipId, modules: readonly string[]): string {
  const src = CLIPS[id];
  if (!src.nav) return `help.clips.${id}.title`;
  const item = NAVIGATION_CONFIG.find((i) => i.id === src.nav)!;
  return navLabelKey(item, modules);
}

export function loadClipScene(id: ClipId): Promise<ClipScene> {
  return CLIPS[id].load().then((m) => m.default);
}
