/**
 * Search in the open conversation (seen-salem-chat-round2-task.md, item 6): the header becomes a search
 * box with «2 من 5» and up/down arrows. The count runs on each message's plain text -- Salem's words and
 * his data lines -- with أ/إ/آ/ا, ة/ه and ى/ي as one letter; the list marks the same matches.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { localeOf } from '../../../lib/direction';
import type { ChatMessage } from '../types';
import { replyPlainText } from './replyText';
import { findMatches } from './searchText';

export function useChatSearch(messages: ChatMessage[]) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const locale = localeOf(i18n.language);
  const total = useMemo(() => (query.trim()
    ? messages.reduce((n, m) => n + findMatches(replyPlainText(m, t, locale), query).length, 0)
    : 0), [messages, query, t, locale]);
  useEffect(() => { setAt(0); }, [query]);
  return {
    open, query, at, total,
    start: () => setOpen(true),
    close: () => { setOpen(false); setQuery(''); },
    setQuery,
    next: () => { if (total) setAt((a) => (a + 1) % total); },
    prev: () => { if (total) setAt((a) => (a - 1 + total) % total); },
  };
}

export type ChatSearch = ReturnType<typeof useChatSearch>;

export function ChatSearchBar({ search }: { search: ChatSearch }) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  const { query, at, total } = search;
  const btn = 'shrink-0 w-10 h-10 inline-flex items-center justify-center !rounded-full text-white hover:bg-white/10 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-white';
  return (
    <header role="search" className="shrink-0 h-14 flex items-center gap-1 ps-1 pe-1 bg-[var(--sc-head)] text-white">
      <button type="button" aria-label={t('ai.search_close')} onClick={search.close} className={btn}>
        <ArrowRight size={22} className="ltr:-scale-x-100" aria-hidden="true" />
      </button>
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => search.setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey) search.prev(); else search.next(); }
        }}
        placeholder={t('ai.search_placeholder')}
        aria-label={t('ai.search_placeholder')}
        className="flex-1 min-w-0 h-10 !rounded-[10px] border-0 bg-white/15 px-3 text-[16px] text-white placeholder:text-white/70 focus:outline-2 focus:outline-white"
      />
      <span role="status" aria-live="polite" className="shrink-0 min-w-[56px] text-center text-sm text-white/90 tabular-nums">
        {query.trim() ? (total ? t('ai.search_count', { at: at + 1, total }) : t('ai.search_none')) : ''}
      </span>
      <button type="button" aria-label={t('ai.search_prev')} onClick={search.prev} disabled={!total} className={btn}>
        <ChevronUp size={22} aria-hidden="true" />
      </button>
      <button type="button" aria-label={t('ai.search_next')} onClick={search.next} disabled={!total} className={btn}>
        <ChevronDown size={22} aria-hidden="true" />
      </button>
    </header>
  );
}
