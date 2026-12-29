// seen-salem-employee-task.md, phase 1 item 3: the data lists under Salem's
// reply are gone, so Salem says the numbers himself -- and every number he
// says must come from the tool results of this turn, from the chat, or from
// his instructions (today's date, the time). Sums and counts of a list are
// worked out here, on the server, so a total he reads off the data passes.

const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
const NUMBER = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;

function canonical(n: number): string {
  return String(Number(n.toFixed(2)));
}

/** The numbers in a text, written plainly ("1,280" → "1280"). */
export function replyNumbers(text: string): string[] {
  const plain = (text || '')
    .replace(ARABIC_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10))
    .replace(/\u066C/g, ',')
    .replace(/\u066B/g, '.');
  return (plain.match(NUMBER) || []).map((raw) => canonical(Number(raw.replace(/,/g, ''))));
}

function addNumber(set: Set<string>, n: number) {
  if (!Number.isFinite(n)) return;
  for (const v of [n, Math.abs(n)]) {
    set.add(canonical(v));
    set.add(canonical(Math.round(v)));
    set.add(canonical(Number(v.toFixed(1))));
    set.add(canonical(Math.floor(v)));
  }
}

function addText(set: Set<string>, text: string) {
  for (const n of replyNumbers(text)) addNumber(set, Number(n));
  // A time "14:30" may be said as "2:30".
  for (const m of text.matchAll(/\b([01]?\d|2[0-3]):[0-5]\d\b/g)) {
    const h = Number(m[1]);
    if (h > 12) addNumber(set, h - 12);
  }
}

function walk(set: Set<string>, value: unknown, depth: number) {
  if (depth > 8 || value === null || value === undefined) return;
  if (typeof value === 'number') return addNumber(set, value);
  if (typeof value === 'string') return addText(set, value);
  if (Array.isArray(value)) {
    addNumber(set, value.length);
    // The sum of each numeric field across the list (a total of what is left, ...).
    const sums = new Map<string, number>();
    for (const item of value) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        for (const [k, v] of Object.entries(item)) {
          const n = typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN;
          if (Number.isFinite(n)) sums.set(k, (sums.get(k) || 0) + n);
        }
      }
      walk(set, item, depth + 1);
    }
    for (const s of sums.values()) addNumber(set, s);
    return;
  }
  if (typeof value === 'object') {
    for (const v of Object.values(value as Record<string, unknown>)) walk(set, v, depth + 1);
  }
}

/** Every number Salem may say this turn. */
export function allowedNumbers(toolResults: unknown[], texts: string[] = []): Set<string> {
  const set = new Set<string>();
  for (const r of toolResults) walk(set, r, 0);
  for (const t of texts) addText(set, t || '');
  return set;
}

/** The numbers in the reply that nothing above supports (each once, in order). */
export function unsupportedNumbers(text: string, allowed: Set<string>): string[] {
  const out: string[] = [];
  for (const n of replyNumbers(text)) {
    if (!allowed.has(n) && !out.includes(n)) out.push(n);
  }
  return out;
}
