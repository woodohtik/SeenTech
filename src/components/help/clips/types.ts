import type { ComponentType } from 'react';

/**
 * A help clip is drawn, not filmed (seen-help-clips-task.md, phase 1): a small screen of Seen
 * (`Scene`, 356 x 210) drawn from a state, and steps that change that state while a pointer
 * shows where to press. The words come from i18n, so a clip follows the language, and the
 * colours from the design tokens, so it follows the dark mode.
 */
export interface ClipStep<S extends object> {
  /** The `data-k` of the element in the scene the pointer goes to. */
  at?: string;
  /** The pointer presses it. */
  click?: boolean;
  /** The line under the clip for this step (help.clips.<id>.sN). */
  capKey: string;
  /** How long the step stays (default 2500). */
  ms?: number;
  /** What the step changes in the scene. */
  state: Partial<S>;
  /** What changes a moment later, inside the same step (a list that drops down, a message that comes). */
  then?: { after: number; state: Partial<S> }[];
}

export interface ClipScene<S extends object = any> {
  initial: S;
  steps: ClipStep<S>[];
  Scene: ComponentType<{ s: S }>;
}
