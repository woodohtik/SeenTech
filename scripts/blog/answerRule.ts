/**
 * The direct answer under an article's H1 (seen-aeo-ai-search-task.md, phase
 * 3; front matter "answer"): long enough to answer, short enough to quote.
 * Apart from frontmatter.ts so the editor's screen can read it (that file
 * reads the disk).
 */
export const ANSWER_WORDS = { min: 40, max: 60 } as const;

export const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;
