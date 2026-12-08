/**
 * The legal texts are kept as the founder wrote them: headings, paragraphs, lists
 * and tables in a small Markdown (src/legal/texts/). This reads that into
 * sections the page draws, so a text is copied in whole and never retyped into
 * code (seen-legal-final-decisions-2026-12-07.md: «النصوص كما هي»).
 *
 *   ### heading          a section
 *   a line of text       a paragraph
 *   - item               a list            1. item   a numbered list
 *   | a | b |            a table: the first row is its column headings,
 *   | --- | --- |        the line of dashes under it is skipped
 *   **words**            bold, inside any of them (see boldParts)
 */
export type LegalBlock =
  | { kind: 'p'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] };
export type LegalSection = { heading: string; blocks: LegalBlock[] };

const cells = (line: string): string[] => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const isRule = (line: string): boolean => /^\|(\s*:?-{3,}:?\s*\|)+$/.test(line.trim());

export function parseLegal(markdown: string): LegalSection[] {
  const sections: LegalSection[] = [];
  let current: LegalSection | null = null;
  const last = (): LegalBlock | undefined => current?.blocks[current.blocks.length - 1];
  let joined = false; // the line before this one was part of a list or a table

  for (const raw of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    if (line === '') { joined = false; continue; }
    if (line.startsWith('### ')) { current = { heading: line.slice(4).trim(), blocks: [] }; sections.push(current); joined = false; continue; }
    if (!current) throw new Error(`legal text: a line before the first heading: ${line.slice(0, 40)}`);

    const bullet = /^- (.+)$/.exec(line);
    const numbered = /^\d+\. (.+)$/.exec(line);
    if (bullet || numbered) {
      const ordered = !!numbered;
      const item = (bullet ?? numbered)![1];
      const open = last();
      if (joined && open?.kind === 'list' && open.ordered === ordered) open.items.push(item);
      else current.blocks.push({ kind: 'list', ordered, items: [item] });
      joined = true;
      continue;
    }
    if (line.startsWith('|')) {
      const open = last();
      if (joined && open?.kind === 'table') {
        if (isRule(line)) continue;
        const row = cells(line);
        if (row.length !== open.head.length) throw new Error(`legal text: a table row of ${row.length} cells under ${open.head.length} headings: ${line.slice(0, 40)}`);
        open.rows.push(row);
      } else {
        current.blocks.push({ kind: 'table', head: cells(line), rows: [] });
      }
      joined = true;
      continue;
    }
    current.blocks.push({ kind: 'p', text: line });
    joined = false;
  }
  return sections;
}

/** A line cut at its **bold** marks: [text, bold?] pairs, in order. */
export function boldParts(text: string): Array<{ text: string; bold: boolean }> {
  return text.split('**').map((part, i) => ({ text: part, bold: i % 2 === 1 })).filter((p) => p.text !== '');
}

/** The text alone, without the marks: for a search, a test, or a page's description. */
export const plainText = (text: string): string => text.split('**').join('');

/** Every line of a document as plain text, in order. */
export function allText(sections: LegalSection[]): string[] {
  const out: string[] = [];
  for (const s of sections) {
    out.push(s.heading);
    for (const b of s.blocks) {
      if (b.kind === 'p') out.push(plainText(b.text));
      else if (b.kind === 'list') out.push(...b.items.map(plainText));
      else out.push(...b.head.map(plainText), ...b.rows.flat().map(plainText));
    }
  }
  return out;
}
