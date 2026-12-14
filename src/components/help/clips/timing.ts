import type { ClipScene } from './types';

/** The clip's rhythm (the mockup's): a moment before the first step, then each step, then a pause before it starts again. */
export const CLIP_LEAD_MS = 300;
export const CLIP_TAIL_MS = 600;
export const STEP_MS = 2500;
/** After the pointer arrives the step lands: sooner when it only points, later when it presses. */
export const LAND_POINT_MS = 500;
export const LAND_CLICK_MS = 860;
/** The press itself, once the pointer has travelled. */
export const PRESS_MS = 720;

export const stepMs = (step: { ms?: number }): number => step.ms ?? STEP_MS;

export function clipDurationMs(scene: Pick<ClipScene, 'steps'>): number {
  return CLIP_LEAD_MS + scene.steps.reduce((sum, s) => sum + stepMs(s), 0) + CLIP_TAIL_MS;
}

/** «0:10» */
export function clipDurationLabel(scene: Pick<ClipScene, 'steps'>): string {
  const s = Math.round(clipDurationMs(scene) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
