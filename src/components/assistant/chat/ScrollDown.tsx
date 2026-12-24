/**
 * «انزل» (seen-salem-chat-round2-task.md, item 5): a round button at the bottom of the chat once the reader
 * is more than 120px from the end, with the number of Salem's replies that finished while they were up
 * there. Pressing it goes to the end. A new question still brings itself to the top as before.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';

export const AWAY_PX = 120;

export function useScrollDown(scrollerRef: React.RefObject<HTMLDivElement | null>, replies: number) {
  const [away, setAway] = useState(false);
  const seen = useRef(replies);
  useEffect(() => { if (!away) seen.current = replies; }, [away, replies]);
  const measure = () => {
    const el = scrollerRef.current;
    if (el) setAway(el.scrollHeight - el.scrollTop - el.clientHeight > AWAY_PX);
  };
  const toEnd = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof el.scrollTo === 'function') el.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
    else el.scrollTop = el.scrollHeight;
    setAway(false);
  };
  return { away, unseen: away ? Math.max(0, replies - seen.current) : 0, measure, toEnd };
}

export function ScrollDownButton({ unseen, onClick }: { unseen: number; onClick: () => void }) {
  const { t } = useTranslation();
  const label = unseen > 0 ? `${t('ai.scroll_down')}، ${t('ai.scroll_down_new', { count: unseen })}` : t('ai.scroll_down');
  return (
    <button
      type="button"
      data-scroll-down=""
      onClick={onClick}
      aria-label={label}
      className="absolute bottom-3 end-3 z-10 w-11 h-11 inline-flex items-center justify-center !rounded-full bg-[var(--sc-in)] text-[var(--sc-muted)] shadow-[0_1px_3px_rgba(11,20,26,.3)] hover:brightness-95"
    >
      <ChevronDown size={24} aria-hidden="true" />
      {unseen > 0 && (
        <span aria-hidden="true" className="absolute -top-2 -start-1 min-w-[22px] h-[22px] px-1 rounded-full bg-[var(--sc-head)] text-white text-sm leading-[22px] font-semibold text-center">
          {unseen}
        </span>
      )}
    </button>
  );
}
