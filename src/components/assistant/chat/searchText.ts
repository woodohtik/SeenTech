/**
 * The chat's search (seen-salem-chat-round2-task.md, item 6): (أ إ آ ا), (ة ه) and (ى ي) count as one,
 * and case is ignored. Each letter maps to exactly one letter, so a match's place in the normalized text
 * is its place in the original, and the highlight lands on the right letters.
 */
const SAME: Record<string, string> = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ة': 'ه', 'ى': 'ي' };

export function normalizeForSearch(text: string): string {
  let out = '';
  for (const ch of text) {
    const lower = ch.toLowerCase();
    out += SAME[ch] ?? (lower.length === ch.length ? lower : ch);
  }
  return out;
}

export interface Match { start: number; end: number }

/** Every place the query appears in the text, in order (none for an empty query). */
export function findMatches(text: string, query: string): Match[] {
  const q = normalizeForSearch(query.trim());
  if (!q) return [];
  const hay = normalizeForSearch(text);
  const found: Match[] = [];
  for (let at = hay.indexOf(q); at !== -1; at = hay.indexOf(q, at + q.length)) found.push({ start: at, end: at + q.length });
  return found;
}
