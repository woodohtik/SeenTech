import { CALLOUT, calloutsHeight } from '../../measurements/styleCalloutLayout';
import { STYLE_ANCHORS } from '../../measurements/figureStyleZones';
import type { StyleGroupKey } from '../../../constants/styleOptions';

/**
 * seen-quick-start-and-no-scroll-order-task.md, phase 4: a piece's measurements
 * in one screen. Pure rules, so "nothing leaves the screen" is counted, not
 * hoped for:
 *
 *   * the measurements' grid shows as many whole rows as its box holds, and
 *     the rest are a press away («الأساسية» / «الإضافية»), never under a scroll;
 *   * the thobe is as tall as its box, with the chosen options' cards on both
 *     sides when there is room for them;
 *   * the shop's «رسومي» view (each measurement written on the thobe) needs
 *     the 640px thobe, which is 727px tall: under that the measurements go to
 *     the panel and the thobe stays for the preferences.
 */

/** A measurement in the grid: its name's line (20px), 4px, its 48px field. */
export const GRID = { rowH: 72, gap: 8 } as const;

/** The whole rows a box `height` px tall holds (at least one); 0 while it is not measured. */
export const gridRows = (height: number): number =>
  (height > 0 ? Math.max(1, Math.floor((height + GRID.gap) / (GRID.rowH + GRID.gap))) : 0);

/** The fields in pages of `capacity`, in their order (the template's). No capacity yet: one page. */
export function gridPages<T>(fields: readonly T[], capacity: number): T[][] {
  if (capacity <= 0 || fields.length <= capacity) return [fields.slice()];
  const pages: T[][] = [];
  for (let i = 0; i < fields.length; i += capacity) pages.push(fields.slice(i, i + capacity));
  return pages;
}

export interface Box { w: number; h: number }

/** The thobe's drawing: 880 wide for 1000 tall. */
const RATIO = 880 / 1000;
/** Under this width its five parts' marks crowd each other (StyleFigurePicker's smallest). */
export const THOBE_MIN = 200;
export const BOARD_MIN = 640;
export const BOARD_MAX = 800;
/** The 640px thobe's height: what the «رسومي» view needs to stay. */
export const BOARD_MIN_HEIGHT = 727;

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

/**
 * The «رسومي» view's thobe (640 to 800 wide) in a box, or null when the box
 * is too small for it. The cards go beside it when the 640px thobe still fits
 * between them.
 */
export function boardFit(box: Box, sides: { L: number; R: number }): { width: number; beside: boolean } | null {
  if (box.h < BOARD_MIN_HEIGHT || box.w < BOARD_MIN) return null;
  const width = Math.max(BOARD_MIN, Math.min(BOARD_MAX, Math.floor(box.h * RATIO), Math.floor(box.w)));
  const between = Math.min(width, Math.floor(box.w - 2 * (CALLOUT.sideMin + CALLOUT.gutter)));
  const cards = Math.max(calloutsHeight(sides.L), calloutsHeight(sides.R));
  return sides.L + sides.R > 0 && between >= BOARD_MIN && cards <= box.h ? { width: between, beside: true } : { width, beside: false };
}

/** The piece page's parts under 900px: one tab each. */
export type MeasureTab = 'measures' | 'figure' | 'extras';
