import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** How long «تراجع» stays (seen-order-inline-customer-task.md, question 9). */
export const UNDO_MS = 6000;

/**
 * Deleting a piece (seen-order-inline-customer-task.md, item 2): at once, no question, as before; and because the bin
 * is now on the piece's own button, «انحذف ثوب 2 · تراجع» for six seconds. «تراجع» puts the line back where it was,
 * with everything it had, and chooses it. A second delete replaces the message (its undo is the second's).
 * `drop` is the page's own removal (the urgent fee going with «مستعجل»): nothing said.
 */
export function usePieceUndo<Line>({ remove, insert, read, nameOf, setPicked }: {
  remove: (index: number) => void;
  insert: (index: number, line: Line) => void;
  /** The line as it is now (the form's values). */
  read: (index: number) => Line;
  /** «ثوب 2». */
  nameOf: (index: number) => string;
  setPicked: (update: (now: number) => number) => void;
}) {
  const { t } = useTranslation();
  const [gone, setGone] = useState<{ line: Line; index: number; name: string; key: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const drop = (index: number) => { remove(index); setPicked((now) => (index < now ? now - 1 : now)); };
  const removeLine = (index: number) => {
    const line = read(index);
    const name = nameOf(index);
    drop(index);
    clearTimeout(timer.current);
    setGone({ line, index, name, key: Date.now() });
    timer.current = setTimeout(() => setGone(null), UNDO_MS);
  };
  const undo = () => {
    if (!gone) return;
    clearTimeout(timer.current);
    insert(gone.index, gone.line);
    setPicked(() => gone.index);
    setGone(null);
  };

  const undoBar = gone && (
    <div data-piece-undo="" className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-3 min-[900px]:bottom-6">
      <div role="status" className="pointer-events-auto flex min-h-12 items-center gap-3 rounded-2xl bg-content px-4 py-1.5 text-sm font-bold text-surface shadow-[0_12px_32px_rgba(14,42,66,0.25)]">
        <span>{t('orders.fit.piece_removed', { name: gone.name })}</span>
        <button type="button" onClick={undo} className="min-h-11 rounded-xl px-3 font-black text-[#9ED3EA] hover:bg-white/10">{t('orders.fit.undo')}</button>
      </div>
    </div>
  );

  return { removeLine, drop, undoBar };
}
