/**
 * The search's matches marked in a piece of text (seen-salem-chat-round2-task.md, item 6): the same
 * comparison as the count -- أ/إ/آ/ا, ة/ه and ى/ي are one letter -- so what is counted is what is marked.
 */
import React from 'react';
import { findMatches } from './searchText';

export function Highlighted({ text, query }: { text: string; query?: string }) {
  const hits = query ? findMatches(text, query) : [];
  if (hits.length === 0) return <>{text}</>;
  const out: React.ReactNode[] = [];
  let at = 0;
  hits.forEach((h, i) => {
    if (h.start > at) out.push(text.slice(at, h.start));
    out.push(<mark key={i} data-hit="" className="rounded-[2px] bg-[var(--sc-mark)] text-[var(--sc-mark-ink)] data-[current]:bg-[var(--sc-mark-now)]">{text.slice(h.start, h.end)}</mark>);
    at = h.end;
  });
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}
