/**
 * Phase 0 of seen-salem-voice-messages-task.md: how a transcript is scored against the sentence that was read.
 * A sentence is «understood» when every key word (a name, an order number, an amount, a fabric) is in the
 * transcript and 80% of its words are right. The run passes with 17 of 20 and a median of 4 seconds at most.
 */

export interface Sentence { n: number; text: string; keys: string[] }
export interface Scored { pass: boolean; accuracy: number; missing: string[] }

export const NEEDED = 17;
export const MAX_MEDIAN_MS = 4000;
const MIN_ACCURACY = 0.8;

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/** The same spoken words written the same way: hamza forms, ta marbuta, alif maqsura, digits, marks, punctuation. */
export function normalizeSpoken(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '') // tashkeel, dagger alif, tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/(\d)[,٬،](?=\d{3}\b)/g, '$1') // 1,200 -> 1200
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** 1 - word error rate (word-level edit distance over the expected words), never below 0. */
export function wordAccuracy(expected: string, got: string): number {
  const a = normalizeSpoken(expected).split(' ').filter(Boolean);
  const b = normalizeSpoken(got).split(' ').filter(Boolean);
  if (a.length === 0) return b.length === 0 ? 1 : 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return Math.max(0, 1 - prev[b.length] / a.length);
}

export function scoreSentence(s: Sentence, got: string): Scored {
  const heard = ` ${normalizeSpoken(got)} `;
  const missing = s.keys.filter((k) => !heard.includes(` ${normalizeSpoken(k)} `));
  const accuracy = wordAccuracy(s.text, got);
  return { pass: missing.length === 0 && accuracy >= MIN_ACCURACY, accuracy, missing };
}

export function verdict(results: Array<{ pass: boolean; ms: number }>) {
  const times = results.map((r) => r.ms).sort((x, y) => x - y);
  const mid = times.length / 2;
  const medianMs = times.length === 0 ? 0 : times.length % 2 ? times[Math.floor(mid)] : (times[mid - 1] + times[mid]) / 2;
  const correct = results.filter((r) => r.pass).length;
  return { correct, total: results.length, medianMs, maxMs: times.at(-1) ?? 0, ok: correct >= NEEDED && medianMs <= MAX_MEDIAN_MS };
}

/** «text | key, key» per line; blank lines and lines starting with # are skipped. */
export function parseSentences(file: string): Sentence[] {
  return file.split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l, i) => {
      const [text, keys = ''] = l.split('|');
      return { n: i + 1, text: text.trim(), keys: keys.split(/[,،]/).map((k) => k.trim()).filter(Boolean) };
    });
}

/**
 * Each sentence scored against its own text, before anything is sent: a key word the sentence does not have
 * (a «الخميس» where it says «للخميس») would fail even a perfect transcript. The ones that fail, by number.
 */
export function sentencesThatFailThemselves(sentences: Sentence[]): Array<{ n: number; missing: string[] }> {
  return sentences
    .map((s) => ({ n: s.n, scored: scoreSentence(s, s.text) }))
    .filter((r) => !r.scored.pass)
    .map((r) => ({ n: r.n, missing: r.scored.missing }));
}
