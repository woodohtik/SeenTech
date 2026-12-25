/**
 * Replying to a message (seen-salem-chat-round2-task.md, item 3): the bar above the input -- «سالم» or
 * «أنت», the message's first line, and × -- and, once sent, the quote at the top of your bubble; pressing
 * it scrolls to the original.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import type { ReplyTarget } from './useMessageActions';

function useWho() {
  const { t } = useTranslation();
  return (role: ReplyTarget['role']) => (role === 'assistant' ? t('ai.name') : t('ai.reply_you'));
}

export function ReplyBar({ target, onCancel }: { target: ReplyTarget; onCancel: () => void }) {
  const { t } = useTranslation();
  const who = useWho()(target.role);
  return (
    <div data-reply-bar="" role="group" aria-label={t('ai.reply_to', { name: who })} className="shrink-0 mx-[10px] mt-1 -mb-1 flex items-center gap-2 rounded-t-[10px] bg-[var(--sc-field)] ps-1 pe-1 pt-1 shadow-[var(--sc-shadow)]">
      <div className="flex-1 min-w-0 rounded-[7px] border-s-4 border-[var(--sc-accent)] bg-[var(--sc-quote)] px-2 py-1">
        <span className="block text-sm leading-[18px] font-semibold text-[var(--sc-accent)]">{who}</span>
        <span className="block text-sm leading-[18px] text-[var(--sc-muted)] truncate">{target.text.split('\n')[0]}</span>
      </div>
      <button
        type="button"
        onClick={onCancel}
        aria-label={t('ai.reply_cancel')}
        className="shrink-0 w-11 h-11 inline-flex items-center justify-center !rounded-full text-[var(--sc-muted)] hover:bg-[var(--sc-hover)]"
      >
        <X size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

export function QuoteInBubble({ quote, onJump }: { quote: ReplyTarget; onJump?: () => void }) {
  const { t } = useTranslation();
  const who = useWho()(quote.role);
  return (
    <button
      type="button"
      data-quote=""
      onClick={onJump}
      disabled={!onJump}
      aria-label={`${t('ai.quote_jump')}: ${who}`}
      className="block w-full mb-1 text-start rounded-[5px] border-s-4 border-[var(--sc-accent)] bg-[var(--sc-quote)] px-2 py-1 enabled:hover:brightness-95 disabled:cursor-default"
    >
      <span className="block text-sm leading-[18px] font-semibold text-[var(--sc-accent)]">{who}</span>
      <span className="block text-sm leading-[18px] text-[var(--sc-muted)] line-clamp-2 whitespace-pre-line">{quote.text}</span>
    </button>
  );
}

/** The original of a quote: the last earlier message from the same side whose text starts with it. */
export function findQuoted(texts: Array<{ role: ReplyTarget['role']; text: string }>, before: number, quote: ReplyTarget): number {
  for (let i = before - 1; i >= 0; i--) {
    if (texts[i].role === quote.role && texts[i].text.startsWith(quote.text)) return i;
  }
  return -1;
}
