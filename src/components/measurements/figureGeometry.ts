import { MEASUREMENT_FIELDS, type MeasurementKey, type MeasurementZone } from '../../constants/measurementFields';
import type { TemplateField } from '../../constants/measurementTemplate';

/**
 * Where each measurement sits on the thobe drawing (seen-figure-template-thobe-redesign-task.md,
 * phase 1): the one source the figure view, «بيانات ورسم» and the printed
 * sheet read. On the 880x1000 canvas:
 *   at    the centre of its box (and of its number on a phone);
 *   line  the measuring line under it, from where to where it is measured;
 *   arc   the collar's arc, for the two neck widths (shown while active);
 *   lead  a dotted line from a box beside its part to the part (the cuff is
 *         too small to carry three boxes);
 *   point where a library or shop measurement is taken (no line of its own).
 * «يمين» and «يسار» are the wearer's: the wearer's right is the picture's left.
 * Replaces figurePositions.ts (the 400x800 drawing).
 */
export interface Pt { x: number; y: number }
export interface FigureGeometry { at: Pt; line?: [Pt, Pt]; arc?: string; lead?: [Pt, Pt]; point?: Pt }

export const THOBE_VIEW = { w: 880, h: 1000 } as const;

export const NECK_ARC = 'M398,104 C398,92 402,80 408,70 C420,58 460,58 472,70 C478,80 482,92 482,104';

const p = (x: number, y: number): Pt => ({ x, y });
const seg = (x1: number, y1: number, x2: number, y2: number): [Pt, Pt] => [p(x1, y1), p(x2, y2)];

export const THOBE_GEOMETRY: Record<MeasurementKey, FigureGeometry> = {
  length: { at: p(350, 640), line: seg(350, 125, 350, 938) },
  shoulder: { at: p(440, 170), line: seg(277, 170, 603, 170) },
  sleeve: { at: p(690, 222), line: seg(635, 134, 847, 473) },
  chest: { at: p(440, 332), line: seg(299, 332, 581, 332) },
  neck: { at: p(592, 64), arc: NECK_ARC, lead: seg(484, 90, 507, 72) },
  handWidth: { at: p(192, 552), line: seg(90, 438, 150, 477), lead: seg(126, 464, 158, 518) },
  midSleeveWidth: { at: p(180, 377), line: seg(143, 353, 217, 400) },
  cuffLength: { at: p(716, 402), line: seg(719, 484, 757, 533), lead: seg(722, 436, 736, 504) },
  bottomWidth: { at: p(440, 850), line: seg(248, 850, 632, 850) },
  sleeveCuff: { at: p(190, 222), line: seg(245, 134, 33, 473) },
  sleeveTopWidth: { at: p(630, 306), line: seg(674, 252, 584, 310) },
  sleeveHem: { at: p(178, 634), line: seg(50, 501, 103, 534), lead: seg(76, 520, 114, 600) },
  cuffWidth: { at: p(694, 560), line: seg(830, 501, 777, 534), lead: seg(802, 520, 760, 548) },
  waist: { at: p(440, 502), line: seg(286, 502, 594, 502) },
  bottomHem: { at: p(528, 942), line: seg(628, 907, 628, 931), lead: seg(613, 936, 628, 919) },
  neckFold: { at: p(288, 64), arc: NECK_ARC, lead: seg(396, 90, 373, 72) },
};

/** A zone's place: its first built-in measurement's box (a shop's own tied to the zone goes beside it). */
const ZONE_ANCHOR = MEASUREMENT_FIELDS.reduce((acc, f) => {
  if (!acc[f.zone]) acc[f.zone] = THOBE_GEOMETRY[f.key].at;
  return acc;
}, {} as Record<MeasurementZone, Pt>);

/** Below the zone's own box, inside the canvas (figureLayout.placeChips keeps it clear of the rest). */
const besideZone = (zone: MeasurementZone): FigureGeometry => {
  const a = ZONE_ANCHOR[zone];
  return { at: p(a.x, Math.min(THOBE_VIEW.h - 40, a.y + 64)), point: a };
};

/** A template field's place on the thobe: built-in from the table, library at its point, a shop's own beside its zone, else none («مقاسات إضافية»). */
export function thobeFieldGeometry(f: TemplateField): FigureGeometry | null {
  if (f.kind === 'builtin') return THOBE_GEOMETRY[f.key as MeasurementKey] ?? null;
  if (f.at) return { at: f.at, point: f.at };
  if (f.zone) return besideZone(f.zone);
  return null;
}

/** Just the box's centre (the places that only need the point). */
export function thobeFieldAt(f: TemplateField): Pt | null {
  return thobeFieldGeometry(f)?.at ?? null;
}
