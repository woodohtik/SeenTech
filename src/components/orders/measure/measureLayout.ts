import { CALLOUT, calloutsHeight } from '../../measurements/styleCalloutLayout';
import { STYLE_ANCHORS } from '../../measurements/figureStyleZones';
import type { StyleGroupKey } from '../../../constants/styleOptions';

/**
 * The piece page's own small thobe (MeasureFigure) in the room it is given.
 * Pure rules, so "nothing leaves the room" is counted, not hoped for: the
 * thobe is as tall as its box, with the chosen options' cards on both sides
 * when there is room for them.
 *
 * The measurements are not laid out here any more: they are the shop's three
 * views, as on the customer's page (seen-piece-measure-views-restore-task.md).
 */

export interface Box { w: number; h: number }

/** The thobe's drawing: 880 wide for 1000 tall. */
const RATIO = 880 / 1000;
/** Under this width its five parts' marks crowd each other (StyleFigurePicker's smallest). */
export const THOBE_MIN = 200;

/** The chosen options' line under the thobe (44px) and the space above it. */
export const STRIP_ROW = 50;

/** How many of the chosen options have their card on each side of the thobe. */
export function calloutSides(groups: readonly StyleGroupKey[]): { L: number; R: number } {
  const sides = { L: 0, R: 0 };
  for (const g of groups) sides[STYLE_ANCHORS[g].side] += 1;
  return sides;
}

export interface ThobeFit {
  /** The drawing's width in px (0: no room at all). */
  width: number;
  /** The chosen options' cards on both sides, with their arrows. */
  beside: boolean;
  /** The room between the drawing and a column of cards. */
  gutter: number;
}

/**
 * The thobe for the preferences in a box: as tall as the box. The cards go
 * beside it when both columns fit the box's height and its width leaves the
 * thobe at least THOBE_MIN -- narrowed for them if it must be. When they do
 * not, the chosen options are one line under the thobe (`strip`), and the
 * thobe gives that line its height.
 */
export function thobeFit(box: Box, sides: { L: number; R: number }, strip = false): ThobeFit {
  const byHeight = Math.floor(box.h * RATIO);
  const alone = Math.floor(Math.max(0, box.h - (strip ? STRIP_ROW : 0)) * RATIO);
  const none: ThobeFit = { width: Math.max(0, Math.min(alone, Math.floor(box.w))), beside: false, gutter: CALLOUT.gutter };
  if (sides.L + sides.R === 0 || Math.max(calloutsHeight(sides.L), calloutsHeight(sides.R)) > box.h) return none;
  const room = (gutter: number) => Math.floor(box.w - 2 * (CALLOUT.sideMin + gutter));
  // The wider gutter (its lines fan out) when it costs the thobe nothing.
  if (room(CALLOUT.gutterSmall) >= byHeight && byHeight >= THOBE_MIN) return { width: byHeight, beside: true, gutter: CALLOUT.gutterSmall };
  const width = Math.min(byHeight, room(CALLOUT.gutter));
  return width >= THOBE_MIN ? { width, beside: true, gutter: CALLOUT.gutter } : none;
}

/** The piece page's parts under 900px: one tab each. */
export type MeasureTab = 'measures' | 'figure' | 'extras';
