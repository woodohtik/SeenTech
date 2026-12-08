/**
 * Parses a spoken or typed Arabic number into a JavaScript number.
 *
 * Covers digits (ASCII, Arabic-Indic and Persian) and spoken Arabic number
 * words in the 0-300 range (the realistic measurement range), with a spoken
 * quarter, half or three quarters after either. Returns `null` for anything
 * it cannot parse exactly, so callers never act on a guessed value.
 *
 * seen-voice-measure-fractions-task.md: Chrome writes a spoken number as
 * digits more often than as words («57 ونص»), so written digits are a part
 * of the sentence too -- one that takes a fraction after it and nothing else.
 */

import { normalizeArabicText } from './normalizeArabic';
import { levenshteinDistance } from './levenshtein';

/** `whole` is a number the recognizer wrote in digits; the others are number words. */
type PartKind = 'hundred' | 'teen' | 'tens' | 'ones' | 'fraction' | 'whole';

interface Part {
  value: number;
  kind: PartKind;
  /** A `whole` written with a decimal point («57.5»): it is complete, a spoken fraction after it is refused. */
  decimal?: boolean;
}

/** Marks a recognizer puts around what was said. A leading dot or comma is not one of them: «.5» is not 5. */
const MARKS_BEFORE = /^[\s،؛:!؟?"'«»()[\]]+/;
const MARKS_AFTER = /[\s.,،؛:!؟?"'«»()[\]]+$/;

/** Normalizes Arabic text so that spelling variants map to the same key. */
function normalize(text: string): string {
  return normalizeArabicText(
    text
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)) // Persian digits
      // A decimal comma between two digits («57,5», «٤٥٫٥»).
      .replace(/(\d)[,٫](?=\d)/g, '$1.')
      // «24½» is «24 ½».
      .replace(/[½¼¾]/g, ' $& ')
  )
    .replace(MARKS_BEFORE, '')
    .replace(MARKS_AFTER, '')
    .replace(/\s+/g, ' ');
}

function build(entries: Array<[string, number, PartKind]>): Map<string, Part> {
  const map = new Map<string, Part>();
  for (const [word, value, kind] of entries) {
    map.set(normalize(word), { value, kind });
  }
  return map;
}

// Single-word numbers.
const SINGLE = build([
  ['صفر', 0, 'ones'],
  ['واحد', 1, 'ones'],
  ['احدى', 1, 'ones'],
  ['اثنان', 2, 'ones'],
  ['ثلاثة', 3, 'ones'],
  ['أربعة', 4, 'ones'],
  ['خمسة', 5, 'ones'],
  ['ستة', 6, 'ones'],
  ['سبعة', 7, 'ones'],
  ['ثمانية', 8, 'ones'],
  ['تسعة', 9, 'ones'],
  ['عشرة', 10, 'teen'],
  ['عشرون', 20, 'tens'],
  ['عشرين', 20, 'tens'],
  ['ثلاثون', 30, 'tens'],
  ['ثلاثين', 30, 'tens'],
  ['أربعون', 40, 'tens'],
  ['أربعين', 40, 'tens'],
  ['خمسون', 50, 'tens'],
  ['خمسين', 50, 'tens'],
  ['ستون', 60, 'tens'],
  ['ستين', 60, 'tens'],
  ['سبعون', 70, 'tens'],
  ['سبعين', 70, 'tens'],
  ['ثمانون', 80, 'tens'],
  ['ثمانين', 80, 'tens'],
  ['تسعون', 90, 'tens'],
  ['تسعين', 90, 'tens'],
  ['مئة', 100, 'hundred'],
  ['مائة', 100, 'hundred'],
  ['مئتان', 200, 'hundred'],
  ['مئتين', 200, 'hundred'],
  ['ثلاثمئة', 300, 'hundred'],
  // As they are said without the ث: not every tailor says it.
  ['تلاتة', 3, 'ones'],
  ['تلات', 3, 'ones'],
  ['تمانية', 8, 'ones'],
  ['تلاتين', 30, 'tens'],
  ['تمانين', 80, 'tens'],
  ['تلتمية', 300, 'hundred'],
]);

// Spoken fraction words -- quarter precision only (the granularity tailors
// actually speak/measure in; eighths are never said out loud here), and the
// same three as the recognizer or a keyboard writes them in symbols.
const FRACTIONS = build([
  ['نص', 0.5, 'fraction'],
  ['نصف', 0.5, 'fraction'],
  ['ربع', 0.25, 'fraction'],
  ['½', 0.5, 'fraction'],
  ['¼', 0.25, 'fraction'],
  ['¾', 0.75, 'fraction'],
  ['1/2', 0.5, 'fraction'],
  ['1/4', 0.25, 'fraction'],
  ['3/4', 0.75, 'fraction'],
]);

// «ونص» heard as «ونس»: a common mishearing, and a whole word of its own -- «نس» alone is nothing.
const MISHEARD_FRACTIONS = build([['ونس', 0.5, 'fraction']]);

// Two-word fraction phrase.
const FRACTION_PHRASES = build([
  ['ثلاثة أرباع', 0.75, 'fraction'],
  // Said without the ة as often as with it ("عشرين وثلاث أرباع").
  ['ثلاث أرباع', 0.75, 'fraction'],
  ['تلاتة أرباع', 0.75, 'fraction'],
  ['تلات أرباع', 0.75, 'fraction'],
  ['3 أرباع', 0.75, 'fraction'],
]);

// Two-word teens (11-19), e.g. "أحد عشر". Keys are the normalized pair.
const TEEN_PHRASES = build([
  ['أحد عشر', 11, 'teen'],
  ['اثنا عشر', 12, 'teen'],
  ['اثني عشر', 12, 'teen'],
  ['ثلاثة عشر', 13, 'teen'],
  ['أربعة عشر', 14, 'teen'],
  ['خمسة عشر', 15, 'teen'],
  ['ستة عشر', 16, 'teen'],
  ['سبعة عشر', 17, 'teen'],
  ['ثمانية عشر', 18, 'teen'],
  ['تسعة عشر', 19, 'teen'],
]);

/** The unit, when it is said with the number: it changes nothing of the value («57 انش ونص»). */
const UNIT_WORDS = new Set(
  ['انش', 'إنش', 'انج', 'بوصة', 'بوصات', 'سانتي', 'سنتي', 'سم', 'سنتيمتر'].map(normalize),
);

/**
 * Steps finer than a quarter, as they are said (decision 2 of the task): never a number. «تلت» is one
 * letter from «تلات» and «ثلثين» one from «ثلاثين», so the one-letter fallback would turn «خمسين وتلت»
 * into 53 -- they are refused by name, before it.
 */
const FINER_THAN_A_QUARTER = new Set(['ثلث', 'تلت', 'ثلثين', 'تلتين', 'ثمن', 'تمن'].map(normalize));

/** «إلا ربع» at the end of the sentence: the number less a quarter («57 إلا ربع» = 56.75). */
const LESS = normalize('إلا');
const QUARTER_AFTER_LESS = new Set(['ربع', 'الربع'].map(normalize));

/**
 * Speech recognition sometimes adds, drops, or swaps a single letter in a
 * spoken number word (e.g. "أربعين" transcribed as "اربعيين" or "اربعن").
 * Falls back to the closest SINGLE entry within edit distance 1 -- never 2+,
 * since these words are short enough that a larger distance risks matching
 * the wrong number. Requires a unique closest match; an ambiguous tie
 * (two entries equally close) returns null rather than guessing.
 */
function fuzzyLookupSingle(word: string): Part | null {
  let best: Part | null = null;
  let bestDistance = Infinity;
  let ambiguous = false;

  for (const [key, part] of SINGLE) {
    const distance = levenshteinDistance(word, key);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = part;
      ambiguous = false;
    } else if (distance === bestDistance && best && (part.value !== best.value || part.kind !== best.kind)) {
      // Only a real ambiguity if the tied entry would change the outcome --
      // two spellings of the same number (e.g. "ثمانون"/"ثمانين", both 80)
      // tying is not a conflict.
      ambiguous = true;
    }
  }

  return bestDistance <= 1 && !ambiguous ? best : null;
}

// Only trust a direct numeric parse when the ENTIRE word is a plain integer
// or decimal -- e.g. "12 كيلو" must fall through to word-parsing (and
// ultimately null) instead of silently parseFloat-ing a leading "12" off of
// trailing garbage.
const PLAIN_NUMBER_RE = /^\d+(\.\d+)?$/;

/**
 * Splits the words into number parts. Handles the conjunction "و"
 * attached to a word (e.g. "وأربعين") as well as a standalone "و".
 * Returns null if any word matches nothing (even fuzzily).
 */
function tokenize(words: string[]): Part[] | null {
  const parts: Part[] = [];

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word === undefined) continue;

    if (word === 'و') continue;

    const wordNoAnd = word.startsWith('و') ? word.slice(1) : null;

    if (FINER_THAN_A_QUARTER.has(word) || (wordNoAnd !== null && FINER_THAN_A_QUARTER.has(wordNoAnd))) return null;

    const next = words[i + 1];
    if (next !== undefined) {
      const pair =
        TEEN_PHRASES.get(`${word} ${next}`) ||
        FRACTION_PHRASES.get(`${word} ${next}`) ||
        (wordNoAnd !== null
          ? TEEN_PHRASES.get(`${wordNoAnd} ${next}`) || FRACTION_PHRASES.get(`${wordNoAnd} ${next}`)
          : undefined);
      if (pair) {
        parts.push(pair);
        i++;
        continue;
      }
    }

    // A number the recognizer wrote in digits. Not after an attached «و»: «خمسين و7» is not how 57 is written.
    if (PLAIN_NUMBER_RE.test(word)) {
      const numeric = parseFloat(word);
      if (!Number.isFinite(numeric)) return null;
      parts.push({ value: numeric, kind: 'whole', decimal: word.includes('.') });
      continue;
    }

    const direct = SINGLE.get(word) || FRACTIONS.get(word) || MISHEARD_FRACTIONS.get(word);
    if (direct) {
      parts.push(direct);
      continue;
    }

    if (wordNoAnd !== null) {
      const stripped = SINGLE.get(wordNoAnd) || FRACTIONS.get(wordNoAnd);
      if (stripped) {
        parts.push(stripped);
        continue;
      }
    }

    const fuzzy = word.startsWith('و')
      ? fuzzyLookupSingle(word.slice(1))
      : fuzzyLookupSingle(word);
    if (fuzzy) {
      parts.push(fuzzy);
      continue;
    }

    return null;
  }

  return parts;
}

/**
 * Combines parts into one value, with an optional trailing spoken fraction
 * ("أربعين ونص" = 40 + 0.5). The fraction, if present, must be the last
 * part -- "ونص أربعين" is not how this is said, so treating it as grammar
 * rather than accepting a fraction anywhere keeps this from mis-parsing
 * unrelated word order as a fraction.
 */
function combine(parts: Part[]): number | null {
  if (parts.length === 0) return null;

  const fractionIndex = parts.findIndex((p) => p.kind === 'fraction');
  if (fractionIndex !== -1) {
    if (fractionIndex !== parts.length - 1) return null;
    const fractionPart = parts[fractionIndex]!;
    const wholeParts = parts.slice(0, fractionIndex);
    if (wholeParts.length === 0) return fractionPart.value;
    // «57.5 ونص»: a fraction written and a fraction said. Which one is meant is a guess.
    if (wholeParts.some((p) => p.decimal)) return null;
    const whole = combineWhole(wholeParts);
    return whole === null ? null : whole + fractionPart.value;
  }

  return combineWhole(parts);
}

/**
 * Combines whole-number parts only. Shape:
 *   [hundreds]? then at most two remaining parts.
 * Two remaining parts must be one tens and one ones, in either order
 * ("خمسة وأربعين" = ones before tens, which is the spoken Arabic order).
 * Zero only stands alone.
 *
 * A number written in digits is the whole of it: no number word before or
 * after («50 7», «57 وخمسين» and «مئة 5» are refused).
 */
function combineWhole(parts: Part[]): number | null {
  if (parts.length === 0) return null;
  if (parts.some((p) => p.kind === 'whole')) return parts.length === 1 ? parts[0]!.value : null;
  if (parts.length > 1 && parts.some((p) => p.value === 0)) return null;

  let total = 0;
  let rest = parts;

  const first = parts[0];
  if (first && first.kind === 'hundred') {
    total = first.value;
    rest = parts.slice(1);
  }

  if (rest.some((p) => p.kind === 'hundred')) return null;

  if (rest.length === 0) return total;

  if (rest.length === 1) {
    const only = rest[0];
    return only ? total + only.value : null;
  }

  if (rest.length === 2) {
    const a = rest[0];
    const b = rest[1];
    if (!a || !b) return null;
    const oneTens =
      (a.kind === 'ones' && b.kind === 'tens') ||
      (a.kind === 'tens' && b.kind === 'ones');
    if (oneTens) return total + a.value + b.value;
  }

  return null;
}

/**
 * The first of a recognizer's readings of one utterance that is a number, in the recognizer's own
 * order; null when none is. The likeliest reading is not always the one written so it can be
 * understood («سبعة وخمسين ونسخة» before «57 ونص»).
 */
export function firstParsedNumber(readings: readonly string[]): number | null {
  for (const reading of readings) {
    const value = parseArabicNumber(reading);
    if (value !== null) return value;
  }
  return null;
}

export function parseArabicNumber(text: string): number | null {
  const normalized = normalize(text);
  if (normalized.length === 0) return null;

  let words = normalized.split(' ').filter((w) => w.length > 0 && !UNIT_WORDS.has(w));
  if (words.length === 0) return null;

  // «إلا ربع» closes the sentence, after a whole number and nothing else: not after another
  // fraction, said or written, and never from nothing («صفر إلا ربع»).
  const n = words.length;
  if (n >= 2 && words[n - 2] === LESS && QUARTER_AFTER_LESS.has(words[n - 1]!)) {
    words = words.slice(0, n - 2);
    const parts = tokenize(words);
    if (parts === null || parts.some((p) => p.kind === 'fraction' || p.decimal)) return null;
    const whole = combineWhole(parts);
    return whole === null || whole < 1 ? null : whole - 0.25;
  }

  const parts = tokenize(words);
  if (parts === null) return null;

  return combine(parts);
}
