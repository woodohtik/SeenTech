// seen-salem-employee-task.md, phase 1 item 2: Salem talks like a person in a
// chat, so the reply is cleaned on the server before anyone sees it -- no
// stars, headings, bullets, numbered lines, « » or emoji. Numbers and names
// are never touched (only Arabic-Indic digits are written as English ones).

const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
function englishDigits(text: string): string {
  return text
    .replace(ARABIC_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10))
    .replace(/(\d)\u066C(?=\d)/g, '$1,') // Arabic thousands separator
    .replace(/(\d)\u066B(?=\d)/g, '$1.'); // Arabic decimal separator
}

// A bullet or a number that starts a list line: "- ", "• ", "1. ", "2) ", "3- ".
const LIST_START = /^\s*(?:[-*•·–—▪◦]+|\d{1,2}\s*[.)\-–])\s+/;
const BANNED_OPENER = /^\s*(?:بالتأكيد|أكيد بالتأكيد)\s*[!،,.:]*\s*/;

function cleanLine(line: string): string {
  let out = line.replace(LIST_START, '');
  out = out.replace(/^\s*#{1,6}\s*/, ''); // a heading
  out = out.replace(/\*+/g, '').replace(/__/g, ''); // bold, italics
  out = out.replace(/#(?=[\s\d]|$)/g, ''); // "#1045"; a link's "#anchor" stays
  out = out.replace(/[«»]/g, '');
  out = out.replace(/\p{Extended_Pictographic}\uFE0F?/gu, '');
  out = out.replace(/[ \t]{2,}/g, ' ').trim();
  // "الطلبات:" at the end of a line, before a list -- the colon goes.
  out = out.replace(/\s*:$/, '');
  return out;
}

export function cleanSalemReply(text: string): string {
  if (!text || !text.trim()) return '';
  const lines = englishDigits(text).replace(/\r\n?/g, '\n').split('\n').map(cleanLine);
  let out = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  out = out.replace(BANNED_OPENER, '');
  return out.trim();
}

/** The messages one reply becomes: a paragraph each, 4 at the most. */
export function splitSalemReply(text: string): string[] {
  const parts = (text || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 4) return parts;
  return [...parts.slice(0, 3), parts.slice(3).join('\n')];
}
