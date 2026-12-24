import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, ThumbsDown, ThumbsUp } from 'lucide-react';
import { localeOf } from '../../lib/direction';
import { cn } from '../../lib/utils';
import { IconButton, Markdown } from './parts';
import { ToolResultCard } from './DataCard';
import { TOOLS, followUpsFor, progressKeyFor, suggestionsFor, type AssistantAccess } from './catalog';
import { clockTime, relativeDay } from './formatters';
import { markdownToPlainText } from './markdown';
import type { ChatMessage, ChatNotice, ChatProgress } from './types';
import { Bubble } from './chat/Bubble';
import { DayDivider } from './chat/DayDivider';
import { SystemChip } from './chat/SystemChip';
import { QuickReplies, TourReplies } from './chat/QuickReplies';
import { AttachmentChip, InventoryActionCard, isInventoryActionTool, type CardOutcomeHandler } from './inventory/InventoryActionCard';

function CopyButton({ text }: { text: string }) {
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
function RatingButtons({ message, onRate }: { message: ChatMessage; onRate: RateReply }) {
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
function RatingComment({ message, onRate, onClose }: { message: ChatMessage; onRate: RateReply; onClose: (id: string) => void }) {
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

// seen-assistant-speed-task.md, phase 5: a finished reply keeps its object,
// so while the next one streams it is not drawn again.
const AssistantReply = React.memo(function AssistantReply({
  message, first, isStreaming, showActions, access, onNavigate, onStartTour, onRate, onCloseRating, onCardOutcome,
}: {
  message: ChatMessage;
  first: boolean;
  isStreaming: boolean;
  /** Rating and copy, under the latest finished reply. */
  showActions: boolean;
  access: AssistantAccess;
  onNavigate: () => void;
  onStartTour: (topic: string) => void;
  onRate: RateReply;
  onCloseRating: (id: string) => void;
  onCardOutcome?: CardOutcomeHandler;
}) {
  const { t, i18n } = useTranslation();
  const results = message.toolResults || [];
  const cards = results.filter((r) => r.name !== 'guidedTour');
  const tours = results.filter((r) => r.name === 'guidedTour' && r.result?.topic && !r.result?.denied);
  const errors = message.toolErrors || [];
  const hasShopData = cards.some((r) => r.result && !r.result.denied && !isInventoryActionTool(r.name));
  const isDone = !isStreaming && typeof message.at === 'number';
  // The empty reply the stream starts with: «يكتب…» shows until its first words.
  if (!message.content && cards.length === 0 && errors.length === 0 && tours.length === 0) return null;

  return (
    <>
      <Bubble
        from="salem"
        first={first}
        time={typeof message.at === 'number' ? clockTime(message.at, localeOf(i18n.language)) : undefined}
        note={isDone && hasShopData ? t('ai.from_your_data') : undefined}
        className={cards.length ? 'w-[80%]' : undefined}
      >
        {message.content && <Markdown source={message.content} onNavigate={onNavigate} className="text-[15px] leading-[20px] text-[var(--sc-ink)] gap-1.5" />}
        {cards.length > 0 && (
          <div className="mt-1 -mx-[3px] flex flex-col gap-1">
            {cards.map((tr, i) => (isInventoryActionTool(tr.name)
              ? <InventoryActionCard key={i} messageId={message.id} toolIndex={results.indexOf(tr)} tool={tr} onCardOutcome={onCardOutcome} onNavigate={onNavigate} />
              : <ToolResultCard key={i} name={tr.name} result={tr.result} access={access} onNavigate={onNavigate} onStartTour={onStartTour} />
            ))}
          </div>
        )}
        {errors.map((toolName, i) => (
          <p key={`err-${i}`} className="m-0 mt-1 text-sm leading-[18px] text-[var(--sc-muted)]">
            {TOOLS[toolName] ? t('ai.tool_error', { what: t(TOOLS[toolName].titleKey) }) : t('ai.tool_error_generic')}
          </p>
        ))}
      </Bubble>

      {tours.map((tr, i) => (
        <TourReplies key={`tour-${i}`} topic={tr.result.topic} action={tr.result.action} onStartTour={onStartTour} />
      ))}

      {isDone && showActions && message.id && (
        <div className="self-start flex items-center -ms-2">
          <RatingButtons message={message} onRate={onRate} />
          {message.content && <CopyButton text={markdownToPlainText(message.content)} />}
        </div>
      )}
      {isDone && message.id && message.rating === 'down' && !message.ratingClosed && (
        <RatingComment message={message} onRate={onRate} onClose={onCloseRating} />
      )}
      {isDone && message.rating && message.ratingClosed && showActions && (
        <p role="status" className="self-start m-0 px-1 text-sm text-[var(--sc-muted)]">{t('ai.rate_thanks')}</p>
      )}
    </>
  );
});

export interface MessageListProps {
  messages: ChatMessage[];
  isSending: boolean;
  progress: ChatProgress | null;
  notice: ChatNotice | null;
  access: AssistantAccess;
  onAsk: (text: string) => void;
  onRetry: () => void;
  onNavigate: () => void;
  onStartTour: (topic: string) => void;
  onRate: RateReply;
  onCloseRating: (id: string) => void;
  /** A Salem draft card was saved or cancelled (seen-salem-actions-inventory-task.md). */
  onCardOutcome?: CardOutcomeHandler;
  /** For Salem's welcome: «هلا {{الاسم}}». */
  userName?: string;
  /** The page open behind the chat, for the welcome's suggestions. */
  pathname?: string;
  /** Out of messages today: a system line at the end. */
  limitMessage?: string | null;
  /** «باقي لك 3 رسائل اليوم», when few remain. */
  remainingNote?: string | null;
}

/**
 * The conversation as a chat (seen-assistant-salem-chat-task.md, items 1-9): the day, the
 * system note, Salem's welcome with the suggestions, then the messages in bubbles -- grouped
 * by side, a day divider where the day changes -- «يكتب…», and the system lines.
 */
export function MessageList({
  messages, isSending, progress, notice, access, onAsk, onRetry, onNavigate, onStartTour, onRate, onCloseRating,
  onCardOutcome, userName, pathname = '/', limitMessage, remainingNote,
}: MessageListProps) {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const lastUserRef = useRef<HTMLDivElement>(null);
  // Follow the end of a reply only when the reader has scrolled down to it themselves.
  const followRef = useRef(false);
  const programmaticRef = useRef(false);
  // The welcome is this conversation's first message: its time is when the conversation began.
  const [openedAt] = useState(() => Date.now());

  const lastUserIndex = messages.reduce((acc, m, i) => (m.role === 'user' ? i : acc), -1);
  const userCount = messages.filter((m) => m.role === 'user').length;

  // A new question: bring it to the top once, so the start of the reply is
  // what the reader sees. The view then stays put while the reply grows.
  useLayoutEffect(() => {
    if (userCount === 0) return;
    followRef.current = false;
    programmaticRef.current = true;
    lastUserRef.current?.scrollIntoView({ block: 'start' });
    window.setTimeout(() => { programmaticRef.current = false; }, 80);
  }, [userCount]);

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el || !followRef.current) return;
    programmaticRef.current = true;
    el.scrollTop = el.scrollHeight;
    window.setTimeout(() => { programmaticRef.current = false; }, 80);
  }, [messages, progress, notice]);

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || programmaticRef.current) return;
    followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  };

  const dayKey = (at: number) => new Date(at).toDateString();
  const dayLabel = (at: number) => {
    const day = relativeDay(at, locale);
    if (!day) return '';
    return 'text' in day ? day.text : t(`ai.day.${day.kind}`);
  };

  const firstAt = messages.find((m) => typeof m.at === 'number')?.at ?? openedAt;
  const name = (userName || '').trim();
  const suggestions = suggestionsFor(pathname, access);
  const last = messages[messages.length - 1];
  const lastReplyIndex = messages.reduce((acc, m, i) => (m.role === 'assistant' ? i : acc), -1);
  const followUps = !isSending && !notice && last?.role === 'assistant' ? followUpsFor(last.toolResults, access) : [];
  const replyStarted = last?.role === 'assistant' && Boolean(last.content || last.toolResults?.length || last.toolErrors?.length);
  const typing = isSending && !replyStarted;

  // Who spoke last, for the groups: the welcome is Salem's; a day divider or the
  // suggestions under the welcome start a new group.
  let shownDay = dayKey(firstAt);
  let lastSide: ChatMessage['role'] | null = suggestions.length > 0 ? null : 'assistant';
  const rows: React.ReactNode[] = [];
  messages.forEach((m, i) => {
    if (typeof m.at === 'number' && dayKey(m.at) !== shownDay) {
      shownDay = dayKey(m.at);
      lastSide = null;
      rows.push(<DayDivider key={`day-${i}`} label={dayLabel(m.at)} />);
    }
    const first = lastSide !== m.role;
    lastSide = m.role;
    if (m.role === 'user') {
      const read = messages.slice(i + 1).some((x) => x.role === 'assistant' && (x.content || x.toolResults?.length || x.toolErrors?.length));
      rows.push(
        <Bubble
          key={i}
          ref={i === lastUserIndex ? lastUserRef : undefined}
          from="me"
          first={first}
          time={typeof m.at === 'number' ? clockTime(m.at, locale) : undefined}
          ticks={read ? 'read' : 'sent'}
          className="whitespace-pre-wrap scroll-mt-5"
        >
          {m.attachment ? <AttachmentChip attachment={m.attachment} /> : m.content}
        </Bubble>
      );
      return;
    }
    rows.push(
      <AssistantReply
        key={i}
        message={m}
        first={first}
        isStreaming={isSending && i === messages.length - 1}
        showActions={i === lastReplyIndex}
        access={access}
        onNavigate={onNavigate}
        onStartTour={onStartTour}
        onRate={onRate}
        onCloseRating={onCloseRating}
        onCardOutcome={onCardOutcome}
      />
    );
  });

  return (
    <div
      ref={scrollerRef}
      onScroll={handleScroll}
      role="log"
      aria-label={t('ai.conversation_label')}
      aria-live="polite"
      // Read out once a reply is complete, not chunk by chunk while it streams.
      aria-busy={isSending}
      className="flex-1 min-h-0 overflow-y-auto px-[14px] pt-1 pb-3 flex flex-col"
    >
      <DayDivider label={dayLabel(firstAt)} />
      <SystemChip>{t('ai.disclaimer')}</SystemChip>
      <Bubble from="salem" first time={clockTime(firstAt, locale)}>
        {name ? t('ai.welcome_greeting', { name }) : t('ai.welcome_greeting_plain')}
      </Bubble>
      {suggestions.length > 0 && (
        <QuickReplies
          variant="chips"
          label={t('ai.try_asking')}
          items={suggestions.map((q) => ({ key: q.id, label: t(q.textKey), onClick: () => onAsk(t(q.textKey)) }))}
        />
      )}

      {rows}

      {typing && (
        <div
          role="status"
          aria-label={t('ai.thinking')}
          data-typing=""
          className="self-start mt-[10px] rounded-[7.5px] rounded-ss-none bg-[var(--sc-in)] shadow-[var(--sc-shadow)] px-[14px] py-[12px] flex gap-1"
        >
          <i className="block w-[7px] h-[7px] rounded-full bg-[var(--sc-muted)]" />
          <i className="block w-[7px] h-[7px] rounded-full bg-[var(--sc-muted)]" />
          <i className="block w-[7px] h-[7px] rounded-full bg-[var(--sc-muted)]" />
          <span className="sr-only">{progress?.tool ? t(progressKeyFor(progress.tool)) : t('ai.thinking')}</span>
        </div>
      )}

      {notice && notice.kind !== 'limit' && (
        <SystemChip live onRetry={notice.canRetry ? onRetry : undefined}>{notice.message}</SystemChip>
      )}
      {limitMessage && <SystemChip live>{limitMessage}</SystemChip>}
      {!limitMessage && remainingNote && <SystemChip live>{remainingNote}</SystemChip>}

      {followUps.length > 0 && (
        <QuickReplies
          variant="chips"
          items={followUps.map((q) => ({ key: q.id, label: t(q.shortKey || q.textKey), onClick: () => onAsk(t(q.textKey)) }))}
        />
      )}
    </div>
  );
}
