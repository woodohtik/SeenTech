// The pages' text is Markdown, as the blog's (marked ships ESM-only; see
// scripts/blog/parseArticleSections.ts for why it is imported this way).
let markedPromise: Promise<typeof import('marked')> | null = null;
const loadMarked = () => (markedPromise ??= import('marked'));

/** A section's text: paragraphs, lists, links. */
export async function mdBlock(src: string): Promise<string> {
  const { marked } = await loadMarked();
  return (await marked.parse(src)).trim();
}

/** One line (an intro, an answer): links and bold, no wrapping paragraph. */
export async function mdInline(src: string): Promise<string> {
  const { marked } = await loadMarked();
  return (await marked.parseInline(src)).trim();
}

/** The text a visitor reads, without the Markdown marks (for JSON-LD). */
export function plainText(src: string): string {
  return src.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').trim();
}
