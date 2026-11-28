/**
 * The curtain calculator (seen-open-verticals-task.md, wave 2, item 3).
 *
 * Per layer (a sheer, a blackout):
 *   - the cut drop = the height + the top and bottom hems, rounded up to the
 *     pattern repeat when there is one;
 *   - the width needed = the opening x the fullness (by heading) + two side hems;
 *   - by drops: widths = width needed / the cloth's width, rounded up; the
 *     metres = widths x the cut drop;
 *   - wide cloth (2.8-3.2 m) is cut along its width when it covers the drop:
 *     the metres = the width needed, one width, no seams.
 * The rail is the opening's width.
 */

/** The furniture piece that opens the calculator (piece_type). */
export const CURTAIN_PIECE = 'ستارة';

export type CurtainHeading = 'wave' | 'pleat' | 'rings' | 'sheer';

/** Each heading's usual fullness (changed on the line). */
export const CURTAIN_HEADINGS: readonly { key: CurtainHeading; fullness: number }[] = [
  { key: 'wave', fullness: 2.2 },
  { key: 'pleat', fullness: 2.5 },
  { key: 'rings', fullness: 2 },
  { key: 'sheer', fullness: 3 },
];

export interface CurtainHems { top: number; bottom: number; side: number }
export const DEFAULT_CURTAIN_HEMS: CurtainHems = { top: 15, bottom: 20, side: 5 };

/** Below this, cloth is never cut along its width. */
const WIDE_CLOTH_CM = 250;

export interface CurtainLayerInput {
  openingWidthCm: number;
  heightCm: number;
  fullness: number;
  fabricWidthCm: number;
  patternRepeatCm: number;
}

export interface CurtainLayerResult {
  method: 'drops' | 'wide';
  cutDropCm: number;
  totalWidthCm: number;
  widths: number;
  meters: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const pos = (n: unknown) => (Number.isFinite(Number(n)) && Number(n) > 0 ? Number(n) : 0);

export function computeCurtainLayer(input: CurtainLayerInput, hems: CurtainHems = DEFAULT_CURTAIN_HEMS): CurtainLayerResult | null {
  const W = pos(input.openingWidthCm);
  const H = pos(input.heightCm);
  const F = pos(input.fullness);
  const FW = pos(input.fabricWidthCm);
  if (!W || !H || !F || !FW) return null;
  const R = pos(input.patternRepeatCm);
  let cutDropCm = H + pos(hems.top) + pos(hems.bottom);
  if (R) cutDropCm = Math.ceil(cutDropCm / R - 1e-9) * R;
  const totalWidthCm = round2(W * F + 2 * pos(hems.side));
  if (FW >= WIDE_CLOTH_CM && FW >= cutDropCm) {
    return { method: 'wide', cutDropCm, totalWidthCm, widths: 1, meters: round2(totalWidthCm / 100) };
  }
  const widths = Math.ceil(totalWidthCm / FW - 1e-9);
  return { method: 'drops', cutDropCm, totalWidthCm, widths, meters: round2((widths * cutDropCm) / 100) };
}

export interface CurtainLayerSpec {
  heading: CurtainHeading;
  fullness: number;
  fabricWidthCm: number;
  patternRepeatCm: number;
}

export interface CurtainInput {
  openingWidthCm: number;
  heightCm: number;
  hems: CurtainHems;
  layers: readonly CurtainLayerSpec[];
}

export interface CurtainResult {
  layers: (CurtainLayerResult | null)[];
  totalMeters: number;
  railMeters: number;
}

export function computeCurtain(input: CurtainInput): CurtainResult {
  const layers = input.layers.map((l) => computeCurtainLayer({
    openingWidthCm: input.openingWidthCm, heightCm: input.heightCm,
    fullness: l.fullness, fabricWidthCm: l.fabricWidthCm, patternRepeatCm: l.patternRepeatCm,
  }, input.hems));
  return {
    layers,
    totalMeters: round2(layers.reduce((s, l) => s + (l ? l.meters : 0), 0)),
    railMeters: round2(pos(input.openingWidthCm) / 100),
  };
}

export function headingFullness(h: CurtainHeading): number {
  return CURTAIN_HEADINGS.find((x) => x.key === h)?.fullness ?? 2;
}

/**
 * What the calculator worked out, as lines for the order details and the
 * work card: the opening, then each layer's widths, drop and metres.
 */
export function curtainSummary(
  t: (key: string, opts?: Record<string, unknown>) => string,
  curtain: CurtainInput | null | undefined,
): string[] {
  if (!curtain || !Array.isArray(curtain.layers)) return [];
  const r = computeCurtain(curtain);
  if (!r.layers.some(Boolean)) return [];
  const out = [t('orders.curtain.summary_opening', { w: pos(curtain.openingWidthCm), h: pos(curtain.heightCm) })];
  r.layers.forEach((l, i) => {
    if (!l) return;
    const spec = curtain.layers[i];
    out.push(t('orders.curtain.summary_layer', {
      n: i + 1, heading: t(`orders.curtain.heading.${spec.heading}`), fullness: spec.fullness,
      widths: l.widths, drop: l.cutDropCm, meters: l.meters,
    }));
  });
  return out;
}
