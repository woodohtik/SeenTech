import type { Locator } from '@playwright/test';

/**
 * seen-salem-chat-buttons-task.md, phase 1, acceptance 2: in every bubble the time is inside, 4px or more from
 * each edge, and on no word -- measured, not a picture. Returns what is wrong, one line each (empty: all good).
 * The words are every text node of the bubble but the time's own and the screen reader's (sr-only), by their
 * line boxes (Range.getClientRects).
 */
export function bubbleTimeProblems(chat: Locator): Promise<string[]> {
  return chat.evaluate((root) => {
    const out: string[] = [];
    const bubbles = [...root.querySelectorAll<HTMLElement>('[data-bubble]')];
    bubbles.forEach((bubble, n) => {
      const time = bubble.querySelector<HTMLElement>('[data-bubble-time]');
      if (!time) return;
      const b = bubble.getBoundingClientRect();
      const tr = time.getBoundingClientRect();
      const label = `bubble ${n + 1} «${(bubble.innerText || '').replace(/\s+/g, ' ').slice(0, 24)}»`;
      const gaps = { top: tr.top - b.top, bottom: b.bottom - tr.bottom, left: tr.left - b.left, right: b.right - tr.right };
      for (const [side, gap] of Object.entries(gaps)) if (gap < 4 - 0.5) out.push(`${label}: the time ${gap.toFixed(1)}px from the ${side}`);
      const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const el = node.parentElement;
        if (!el || !node.textContent?.trim() || time.contains(el) || el.closest('.sr-only')) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) {
          const overlapX = Math.min(r.right, tr.right) - Math.max(r.left, tr.left);
          const overlapY = Math.min(r.bottom, tr.bottom) - Math.max(r.top, tr.top);
          if (overlapX > 0.5 && overlapY > 2) { out.push(`${label}: the time on «${node.textContent.trim().slice(0, 16)}»`); break; }
        }
      }
    });
    return out;
  });
}
