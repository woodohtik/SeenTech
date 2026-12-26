/**
 * Phase 0 of seen-measure-pen-task.md: the reader is measured on real handwriting before the pen
 * goes into the app. 40 measurements, written on /measurements/pen-samples (staging) by the founder
 * and two of the staff; each writer's ink is saved as a file on their device, and goes to
 * docs/founder/pen/ (outside git). scripts/pen/accuracy.ts reads every file with the same reader
 * the app will use, and decides the gate: 95% right the first time, 1% or less wrong with no question.
 */
import type { DigitSet, PenDecision, Stroke } from './readNumber';

export type PenForm = 'whole' | 'slash' | 'stacked' | 'decimal';
export interface PenPrompt { id: string; text: string; value: number; form: PenForm }

const P = (id: string, text: string, value: number, form: PenForm): PenPrompt => ({ id, text, value, form });

/** The 40, in the order they are written. `text` is how it is written («58 1/2»); `value` what the field keeps. */
export const PEN_PROMPTS: readonly PenPrompt[] = [
  P('w01', '58', 58, 'whole'), P('s01', '58 1/2', 58.5, 'slash'), P('k01', '24 3/4', 24.75, 'stacked'), P('d01', '61.5', 61.5, 'decimal'),
  P('w02', '17', 17, 'whole'), P('s02', '24 3/4', 24.75, 'slash'), P('k02', '17 1/4', 17.25, 'stacked'), P('d02', '22.25', 22.25, 'decimal'),
  P('w03', '42', 42, 'whole'), P('s03', '17 1/4', 17.25, 'slash'), P('k03', '60 1/2', 60.5, 'stacked'), P('d03', '9.5', 9.5, 'decimal'),
  P('w04', '9', 9, 'whole'), P('s04', '61 1/2', 61.5, 'slash'), P('k04', '9 3/4', 9.75, 'stacked'), P('d04', '47.75', 47.75, 'decimal'),
  P('w05', '60', 60, 'whole'), P('s05', '9 3/4', 9.75, 'slash'), P('k05', '33 1/4', 33.25, 'stacked'), P('d05', '18.5', 18.5, 'decimal'),
  P('w06', '33', 33, 'whole'), P('s06', '15 1/2', 15.5, 'slash'), P('k06', '46 1/2', 46.5, 'stacked'), P('d06', '70.25', 70.25, 'decimal'),
  P('w07', '26', 26, 'whole'), P('s07', '33 1/4', 33.25, 'slash'), P('k07', '19 3/4', 19.75, 'stacked'), P('d07', '13.5', 13.5, 'decimal'),
  P('w08', '71', 71, 'whole'), P('s08', '22 3/4', 22.75, 'slash'), P('k08', '28 1/2', 28.5, 'stacked'), P('d08', '56.75', 56.75, 'decimal'),
  P('w09', '14', 14, 'whole'), P('s09', '7 1/2', 7.5, 'slash'),
  P('w10', '69', 69, 'whole'), P('s10', '46 1/4', 46.25, 'slash'),
  P('w11', '38', 38, 'whole'), P('s11', '19 1/2', 19.5, 'slash'),
  P('w12', '50', 50, 'whole'), P('s12', '28 3/4', 28.75, 'slash'),
];

const AR = '٠١٢٣٤٥٦٧٨٩';
/** The measurement as the writer is asked to write it, in the digits being written. */
export function promptLabel(p: PenPrompt, set: DigitSet): string {
  return set === 'w' ? p.text : p.text.replace(/\d/g, (d) => AR[+d]).replace('.', '٫');
}

export interface PenSample { id: string; strokes: Stroke[] }
export interface PenSampleFile {
  version: 1;
  set: DigitSet;
  /** «كاتب 1»: never a name. */
  writer: string;
  at: string;
  device: { pointer: string; width: number; height: number };
  samples: PenSample[];
}

const IDS = new Set(PEN_PROMPTS.map((p) => p.id));
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

/** A file from the samples page, checked: a file that is not one is refused, not half read. */
export function parseSampleFile(text: string): PenSampleFile {
  const f = JSON.parse(text) as PenSampleFile;
  if (f?.version !== 1) throw new Error('pen samples: not version 1');
  if (f.set !== 'w' && f.set !== 'a') throw new Error('pen samples: the digit set is w or a');
  if (!Array.isArray(f.samples)) throw new Error('pen samples: no samples');
  for (const s of f.samples) {
    if (!IDS.has(s?.id)) throw new Error(`pen samples: ${String(s?.id)} is not one of the 40`);
    if (!Array.isArray(s.strokes) || !s.strokes.every((st) => Array.isArray(st) && st.every((pt) => Array.isArray(pt) && pt.length >= 2 && pt.every(isNum)))) {
      throw new Error(`pen samples: ${s.id} has a stroke that is not points`);
    }
  }
  return f;
}

/** The task's gate. */
export const PASS = { right: 0.95, wrongSilent: 0.01 } as const;

export interface PenScore {
  total: number;
  right: number;
  asked: number;
  /** Asked, and the right number was one of the choices. */
  askedWithAnswer: number;
  unread: number;
  wrongSilent: number;
  wrong: Array<{ id: string; expected: number; read: number }>;
  pass: boolean;
}

const VALUE = new Map(PEN_PROMPTS.map((p) => [p.id, p.value]));

export function scoreReadings(readings: Array<{ id: string; decision: PenDecision }>): PenScore {
  const s: PenScore = { total: readings.length, right: 0, asked: 0, askedWithAnswer: 0, unread: 0, wrongSilent: 0, wrong: [], pass: false };
  for (const { id, decision } of readings) {
    const expected = VALUE.get(id)!;
    if (decision.kind === 'set') {
      if (decision.value === expected) s.right++;
      else { s.wrongSilent++; s.wrong.push({ id, expected, read: decision.value }); }
    } else if (decision.kind === 'ask') {
      s.asked++;
      if (decision.options.includes(expected)) s.askedWithAnswer++;
    } else s.unread++;
  }
  s.pass = s.total > 0 && s.right / s.total >= PASS.right && s.wrongSilent / s.total <= PASS.wrongSilent;
  return s;
}
