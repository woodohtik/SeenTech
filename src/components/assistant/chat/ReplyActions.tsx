// The buttons under Salem's latest reply -- copy, useful / not useful and the "what went wrong?"
// box -- moved word for word out of MessageList.tsx (seen-salem-chat-round2-task.md, to make room).
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, ThumbsDown, ThumbsUp } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { IconButton } from '../parts';
import type { ChatMessage } from '../types';

export function CopyButton({ text }: { text: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard access (an insecure origin, or a denied permission): nothing to show.
    }
  };

  return (
    <IconButton size={44} label={copied ? t('ai.copied') : t('ai.copy_answer')} onClick={copy} className="text-[var(--sc-muted)]">
      {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
    </IconButton>
  );
}

export type RateReply = (messageId: string, rating: 'up' | 'down', comment?: string | null) => Promise<boolean>;

/** "Useful / not useful" under Salem's latest reply. */
export function RatingButtons({ message, onRate }: { message: ChatMessage; onRate: RateReply }) {
  const { t } = useTranslation();
  const rating = message.rating;
  return (
    <>
      <IconButton
        size={44}
        label={t('ai.rate_up')}
        aria-pressed={rating === 'up'}
        onClick={() => { if (rating !== 'up') void onRate(message.id!, 'up'); }}
        className={cn('text-[var(--sc-muted)]', rating === 'up' && 'text-success hover:text-success')}
      >
        <ThumbsUp size={18} aria-hidden="true" fill={rating === 'up' ? 'currentColor' : 'none'} />
      </IconButton>
      <IconButton
        size={44}
        label={t('ai.rate_down')}
        aria-pressed={rating === 'down'}
        onClick={() => { if (rating !== 'down') void onRate(message.id!, 'down'); }}
        className={cn('text-[var(--sc-muted)]', rating === 'down' && 'text-danger hover:text-danger')}
      >
        <ThumbsDown size={18} aria-hidden="true" fill={rating === 'down' ? 'currentColor' : 'none'} />
      </IconButton>
    </>
  );
}

/** The optional "what went wrong?" after "not useful". */
export function RatingComment({ message, onRate, onClose }: { message: ChatMessage; onRate: RateReply; onClose: (id: string) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);

  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    await onRate(message.id!, 'down', text.trim());
    setSending(false);
  };

  return (
    <div className="self-start w-[min(80%,360px)] mt-[2px] rounded-[7.5px] bg-[var(--sc-in)] shadow-[var(--sc-shadow)] p-3 flex flex-col gap-2">
      <label htmlFor={`rate-${message.id}`} className="text-sm font-semibold">{t('ai.rate_down_question')}</label>
      <textarea
        id={`rate-${message.id}`}
        ref={inputRef}
        rows={2}
        maxLength={500}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t('ai.rate_down_placeholder')}
        className="w-full min-h-0 resize-none !rounded-[10px] border border-[var(--sc-line)] bg-[var(--sc-field)] px-3 py-2 text-[16px] leading-[1.5] text-[var(--sc-ink)] placeholder:text-[var(--sc-muted)] focus:border-[var(--sc-accent)] focus:outline-none"
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={send}
          disabled={!text.trim() || sending}
          className="min-h-11 px-4 !rounded-full bg-[var(--sc-head)] text-white text-sm font-semibold hover:brightness-110 disabled:opacity-50"
        >
          {t('ai.rate_send')}
        </button>
        <button
          type="button"
          onClick={() => onClose(message.id!)}
          className="min-h-11 px-3 !rounded-full text-sm font-semibold text-[var(--sc-muted)] hover:bg-black/5"
        >
          {t('ai.rate_skip')}
        </button>
      </div>
    </div>
  );
}
