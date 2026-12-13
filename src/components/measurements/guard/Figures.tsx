import React from 'react';

/**
 * A guard message's figures, each in its own left-to-right island (seen-full-live-test-2026-12-13-task.md, ت5).
 * The messages mark their figures with U+2066 ... U+2069; on screen those marks alone still let «23 ½» turn into
 * «½ 23» inside the Arabic sentence. Here each figure becomes <bdi dir="ltr">, with the fraction right after its
 * number («23½»). Text with no marks comes back as it is.
 */
const MARKED = /⁦([^⁩]*)⁩/g;

export function withFigures(message: string): React.ReactNode {
  if (!message.includes('⁦')) return message;
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const m of message.matchAll(MARKED)) {
    if (m.index! > at) out.push(message.slice(at, m.index));
    out.push(<bdi key={m.index} dir="ltr" className="tabular-nums">{m[1].replace(/(\d) ([¼½¾])/, '$1$2')}</bdi>);
    at = m.index! + m[0].length;
  }
  if (at < message.length) out.push(message.slice(at));
  return out;
}
