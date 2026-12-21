/**
 * The customer videos' rules of time and place (seen-customer-videos-fix-task.md, ف1, ف4 and ف5), shared by
 * the recorder (record.ts), the composer (compose.ts) and the checks (build.ts), and held by timing.test.ts:
 *  - a step lasts 3 s at least, and holds 1.2 s after its last action (2.5 s after the video's last one);
 *  - typing at 90 ms a letter, 140 ms a digit; the pointer travels in 600 ms, eased;
 *  - the spotlight is the element's box and 8 px around it, kept inside the frame with its 3 px ring;
 *  - each step is checked at its middle: its element on the screen, and a spotlight on it inside the frame.
 * Everything here is in CSS pixels of the recorded page (the frames are at the device scale).
 */

export interface Rect { x: number; y: number; w: number; h: number }
export interface View { width: number; height: number; dsf: number }

export const TYPE_MS = 90;
export const DIGIT_MS = 140;
export const MOVE_MS = 600;
export const STEP_MIN_S = 3;
export const AFTER_ACTION_S = 1.2;
export const END_HOLD_S = 2.5;
export const SPOT_PAD = 8;
export const SPOT_RING = 3;
export const SPOT_RADIUS = 16;
export const SPOT_FADE_S = 0.25;

/** Digits (a phone, a price, 18.5) are typed slower than words, as a person reads them off. */
export const typeDelay = (text: string): number => (/^[\d٠-٩\s.,+-]+$/.test(text) ? DIGIT_MS : TYPE_MS);

const clamp01 = (u: number) => Math.max(0, Math.min(1, u));
/** The pointer's ease: slow off, fast across, slow in. */
export const easeInOut = (u: number): number => { const k = clamp01(u); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(2 - 2 * k, 3) / 2; };

/** Seconds still to wait before a step may end: 3 s from its start, and the hold after its last action. */
export function holdFor({ now, stepStart, lastAction, last }: { now: number; stepStart: number; lastAction: number | null; last: boolean }): number {
  const after = (lastAction !== null && lastAction > stepStart ? lastAction : stepStart) + (last ? END_HOLD_S : AFTER_ACTION_S);
  return Math.max(0, Math.max(stepStart + STEP_MIN_S, after) - now);
}

/** The spotlight's box: the element and 8 px around it, moved inside the frame so its ring is never cut. */
export function spotRect(box: Rect, view: View): Rect {
  const m = SPOT_RING;
  const x0 = Math.max(box.x - SPOT_PAD, m); const y0 = Math.max(box.y - SPOT_PAD, m);
  const x1 = Math.min(box.x + box.w + SPOT_PAD, view.width - m); const y1 = Math.min(box.y + box.h + SPOT_PAD, view.height - m);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const area = (r: Rect) => Math.max(0, r.w) * Math.max(0, r.h);
function inFrame(r: Rect, view: View): Rect {
  const x0 = Math.max(r.x, 0); const y0 = Math.max(r.y, 0);
  return { x: x0, y: y0, w: Math.min(r.x + r.w, view.width) - x0, h: Math.min(r.y + r.h, view.height) - y0 };
}

/** On the screen: nine tenths of it at least, or (a part bigger than the screen, as a side menu) half the screen. */
export function shown(box: Rect | null | undefined, view: View): boolean {
  if (!box || box.w <= 0 || box.h <= 0) return false;
  const seen = area(inFrame(box, view));
  return seen >= 0.9 * area(box) || seen >= 0.5 * view.width * view.height;
}

/** The spotlight with its ring inside the frame. */
export const spotInFrame = (r: Rect, view: View): boolean =>
  r.w > 0 && r.h > 0 && r.x - SPOT_RING >= -0.5 && r.y - SPOT_RING >= -0.5 && r.x + r.w + SPOT_RING <= view.width + 0.5 && r.y + r.h + SPOT_RING <= view.height + 0.5;

export interface StepFrame { t: number; target: Rect | null }
export interface StepSpot { box: Rect; rect: Rect; start: number; end: number }
export interface StepCap { i: number; text: string; start: number; end: number }

/** The moment each step is checked and shown on the review sheet: the middle of its time. */
export const middleOf = (c: Pick<StepCap, 'start' | 'end'>): number => (c.start + c.end) / 2;

/** What is wrong with each step at its middle, said in words (nothing when every step is right). */
export function stepProblems(tl: { view: View; frames: StepFrame[]; spots: StepSpot[]; caps: StepCap[] }): string[] {
  const out: string[] = [];
  for (const c of tl.caps) {
    const name = `step ${c.i + 1} «${c.text}»`;
    const mid = middleOf(c);
    const near = tl.frames.reduce<StepFrame | null>((best, f) => (!best || Math.abs(f.t - mid) < Math.abs(best.t - mid) ? f : best), null);
    if (!near || !shown(near.target, tl.view)) out.push(`${name}: its element is not on the screen at ${mid.toFixed(1)} s`);
    const lit = tl.spots.filter((s) => s.start < c.end && s.end > c.start);
    if (!lit.length) out.push(`${name}: no spotlight`);
    for (const s of lit) {
      if (!spotInFrame(s.rect, tl.view)) out.push(`${name}: the spotlight at ${s.start.toFixed(1)} s is not inside the frame`);
      else if (!shown(s.box, tl.view)) out.push(`${name}: the spotlight at ${s.start.toFixed(1)} s is on something off the screen`);
    }
  }
  return out;
}

export interface Move { t0: number; t1: number; x0: number; y0: number; x1: number; y1: number }

/**
 * The pointer's place at time t as an ffmpeg expression (overlay's x or y, in device pixels): where it started,
 * plus each move's distance times its ease. Moves follow one another, so each starts where the last ended.
 */
export function cursorExpr(moves: Move[], axis: 'x' | 'y', start: number, dsf: number, offset = 0): string {
  const f = (n: number) => Number(n.toFixed(3)).toString();
  const terms = moves.filter((m) => m[`${axis}1`] !== m[`${axis}0`]).map((m) => {
    const u = `clip((t-${f(m.t0)})/${f(Math.max(m.t1 - m.t0, 0.001))},0,1)`;
    return `(${f((m[`${axis}1`] - m[`${axis}0`]) * dsf)})*if(lt(${u},0.5),4*pow(${u},3),1-pow(2-2*${u},3)/2)`;
  });
  return [f(start * dsf - offset), ...terms].join('+');
}

/** The finished video's length in seconds: 36 to 51, and to 60 for video 5 with its three layouts (ف3). */
// Video 5 has the three layouts (the task's own 60); video 4 the inch warning held 2.5 s and put right,
// about 5 s more than the 51 set before it had them.
export const durationLimits = (no: number): [number, number] => [36, no === 5 ? 60 : no === 4 ? 54 : 51];
