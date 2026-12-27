import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { localeOf } from '../../lib/direction';
import { Markdown } from './parts';
import { TOOLS, followUpsFor, progressKeyFor, suggestionsFor, type AssistantAccess } from './catalog';
import { clockTime, relativeDay } from './formatters';
import type { ChatMessage, ChatNotice, ChatProgress } from './types';
import { Bubble, TimeSpace } from './chat/Bubble';
import { DayDivider } from './chat/DayDivider';
import { SystemChip } from './chat/SystemChip';
import { QuickReplies, TourReplies } from './chat/QuickReplies';
import { ToolMessage } from './chat/ToolMessage';
import { PageButtons } from './chat/PageButtons';
import { isDataTool, replyPlainText } from './chat/replyText';
import { CopyButton, RatingButtons, RatingComment, type RateReply } from './chat/ReplyActions';
export type { RateReply } from './chat/ReplyActions';
import { cn } from '../../lib/utils';
import { useMessageActions, type ReplyTarget } from './chat/useMessageActions';
import { UserMessage } from './chat/UserMessage';
import { findQuoted } from './chat/ReplyBar';
import { ScrollDownButton, useScrollDown } from './chat/ScrollDown';
import { isInventoryActionTool, type CardOutcomeHandler } from './inventory/InventoryActionCard';
import { ActionText, actionHost, draftFor, type ActionHost } from './inventory/ActionText';
import { DraftButtons, ImportButtons, LocalLinks } from './inventory/ActionButtons';
import { pageRoutes } from './chat/PageButtons';

// seen-assistant-speed-task.md, phase 5: a finished reply keeps its object,
// so while the next one streams it is not drawn again.
const AssistantReply = React.memo(function AssistantReply({
  message, index, first, isStreaming, showActions, access, onNavigate, onStartTour, onRate, onCloseRating, onReply, entering, highlight, host, sending, localDraft,
}: {
  /** The newest draft's buttons go under this message (actionHost). */
  host?: ActionHost;
  /** Salem is writing: the draft's buttons are off. */
  sending?: boolean;
  /** For a local answer's «افتح شاشة الإضافة»: the draft it is about. */
  localDraft?: any;
  index: number;
  onReply?: (target: ReplyTarget) => void;
  highlight?: string;
  /** Round 2, item 8: a reply that arrived now slides in; a reopened one does not. */
  entering?: boolean;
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
  const data = results.filter((r) => isDataTool(r.name));
  const actions = results.filter((r) => isInventoryActionTool(r.name));
  const cards = [...data, ...actions];
  const tours = results.filter((r) => r.name === 'guidedTour' && r.result?.topic && !r.result?.denied);
  const errors = message.toolErrors || [];
  const hasShopData = data.some((r) => r.result && !r.result.denied);
  const isDone = !isStreaming && typeof message.at === 'number';
  const menu = useMessageActions({ enabled: isDone, side: 'salem', text: () => replyPlainText(message, t, localeOf(i18n.language)), onReply });
  // A press on a draft's button: «يكتب…» until the save is done (seen-salem-chat-buttons-task.md, phase 3).
  if (message.local?.pending) return <TypingBubble />;
  // The empty reply the stream starts with: «يكتب…» shows until its first words.
  if (!message.content && cards.length === 0 && errors.length === 0 && tours.length === 0) return null;
  // Which part ends the bubble: the time's room goes on its last line (Bubble.tsx, TimeSpace).
  const lastPart = errors.length ? 'errors' : actions.length ? 'actions' : data.length ? 'data' : 'content';
  // Buttons under it (the draft's, «افتح المخزون», «وريني وين», «افتح التقارير»): the bubble takes their width.
  const canCreate = access.can('inventory.create');
  const hosting = Boolean(host && canCreate && host.index === index);
  const buttonsUnder = hosting || Boolean(message.local?.link) || (isDone && (tours.length > 0 || pageRoutes(data, access).length > 0));
  const oldDraft = actions.some((tr) => !tr.live && !tr.outcome && tr.result?.ready && !tr.result?.denied);

  return (
    <>
      <Bubble
        from="salem"
        first={first}
        time={typeof message.at === 'number' ? clockTime(message.at, localeOf(i18n.language)) : undefined}
        note={isDone && hasShopData ? t('ai.from_your_data') : undefined}
        className={cn(buttonsUnder && 'w-[80%]', entering && 'sc-enter')}
        ref={menu.bubbleRef}
        data-msg-index={index}
        corner={menu.corner}
        {...menu.bubbleProps}
      >
        {menu.menu}
        {message.content && <Markdown source={message.content} highlight={highlight} onNavigate={onNavigate} timeSpace={lastPart === 'content'} className="text-[15px] leading-[20px] text-[var(--sc-ink)] gap-1.5" />}
        {/* Round 2, item 10: the data as lines in the same bubble, not cards. */}
        {data.map((tr, i) => (
          <div key={`d-${i}`} className={message.content || i > 0 ? 'mt-[1.2em]' : undefined}><ToolMessage name={tr.name} result={tr.result} highlight={highlight} timeSpace={lastPart === 'data' && i === data.length - 1} /></div>
        ))}
        {/* seen-salem-chat-buttons-task.md, phase 2: the draft as words; its buttons are under the bubble. */}
        {actions.map((tr, i) => (
          <div key={`a-${i}`} className={message.content || data.length || i > 0 ? 'mt-[1.2em]' : undefined}>
            <ActionText tool={tr} highlight={highlight} timeSpace={lastPart === 'actions' && i === actions.length - 1} />
          </div>
        ))}
        {errors.map((toolName, i) => (
          <p key={`err-${i}`} className="m-0 mt-1 text-sm leading-[18px] text-[var(--sc-muted)]">
            {TOOLS[toolName] ? t('ai.tool_error', { what: t(TOOLS[toolName].titleKey) }) : t('ai.tool_error_generic')}
            {i === errors.length - 1 && <TimeSpace />}
          </p>
        ))}
      </Bubble>

      {hosting && host!.tool.name === 'draftInventoryImport' && <ImportButtons card={host!.card} result={host!.tool.result} disabled={Boolean(sending)} />}
      {hosting && host!.tool.name === 'draftInventoryItem' && <DraftButtons card={host!.card} draft={host!.tool.result.draft} disabled={Boolean(sending)} />}
      {message.local?.link && <LocalLinks link={message.local.link} card={message.local.card} draft={localDraft} onNavigate={onNavigate} />}
      {oldDraft && <p className="self-start m-0 mt-[2px] px-1 text-sm leading-[18px] text-[var(--sc-muted)]">{t('ai.inventory.old_draft')}</p>}
      {isDone && <PageButtons results={data} access={access} onNavigate={onNavigate} />}
      {tours.map((tr, i) => (
        <TourReplies key={`tour-${i}`} topic={tr.result.topic} action={tr.result.action} onStartTour={onStartTour} />
      ))}

      {isDone && showActions && message.id && (
        <div className="self-start flex items-center -ms-2">
          <RatingButtons message={message} onRate={onRate} />
          {(message.content || data.length > 0) && <CopyButton text={replyPlainText(message, t, localeOf(i18n.language))} />}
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

/** «يكتب…»: Salem's three dots, while a reply comes or a draft's save runs. */
function TypingBubble({ label }: { label?: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t('ai.thinking')}
      data-typing=""
      className="self-start mt-[10px] rounded-[7.5px] rounded-ss-none bg-[var(--sc-in)] shadow-[var(--sc-shadow)] px-[14px] py-[12px] flex gap-1"
    >
      <i className="block w-[7px] h-[7px] rounded-full bg-[var(--sc-muted)]" />
      <i className="block w-[7px] h-[7px] rounded-full bg-[var(--sc-muted)]" />
      <i className="block w-[7px] h-[7px] rounded-full bg-[var(--sc-muted)]" />
      <span className="sr-only">{label ?? t('ai.thinking')}</span>
    </div>
  );
}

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
  /** Round 2, item 3: reply to a message (swipe or the menu). */
  onReply?: (target: ReplyTarget) => void;
  /** Round 2, item 6: the words searched for, and which match is the current one. */
  search?: { query: string; at: number };
}

/**
 * The conversation as a chat (seen-assistant-salem-chat-task.md, items 1-9): the day, the
 * system note, Salem's welcome with the suggestions, then the messages in bubbles -- grouped
 * by side, a day divider where the day changes -- «يكتب…», and the system lines.
 */
export function MessageList({
  messages, isSending, progress, notice, access, onAsk, onRetry, onNavigate, onStartTour, onRate, onCloseRating,
  userName, pathname = '/', limitMessage, remainingNote, onReply, search,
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
  // Round 2, item 8: only messages that arrive while the chat is open slide in -- not a reopened
  // conversation. A new or reopened conversation (fewer messages, or another first one) resets it.
  const baseline = useRef({ count: messages.length, first: messages[0] });
  if (messages.length < baseline.current.count || (baseline.current.first && messages[0] !== baseline.current.first)) {
    baseline.current = { count: messages.length, first: messages[0] };
  }
  if (!baseline.current.first && messages[0]) baseline.current.first = messages[0];
  // Each message's plain text, only when a quote needs its original (not on every streamed piece).
  const plain = useMemo(() => (messages.some((m) => m.quote) ? messages.map((m) => ({ role: m.role, text: replyPlainText(m, t, locale) })) : []), [messages, t, locale]);
  const finished = messages.filter((m) => m.role === 'assistant' && typeof m.at === 'number').length;
  const down = useScrollDown(scrollerRef, finished);
  const highlight = search?.query.trim() || undefined;
  const jumpTo = (i: number) => {
    const el = scrollerRef.current?.querySelector<HTMLElement>(`[data-msg-index="${i}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.setAttribute('data-flash', '');
    window.setTimeout(() => el.removeAttribute('data-flash'), 1200);
  };
  // The current match: marked and brought into view.
  useEffect(() => {
    const marks = Array.from(scrollerRef.current?.querySelectorAll<HTMLElement>('mark[data-hit]') ?? []);
    marks.forEach((m) => m.removeAttribute('data-current'));
    if (!highlight || marks.length === 0) return;
    const current = marks[Math.min(search?.at ?? 0, marks.length - 1)];
    current.setAttribute('data-current', '');
    current.scrollIntoView?.({ block: 'center' });
  }, [highlight, search?.at, messages]);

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
    down.measure();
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
  const host = actionHost(messages);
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
      const quoted = m.quote ? findQuoted(plain, i, m.quote) : -1;
      rows.push(
        <UserMessage
          key={i}
          message={m}
          index={i}
          first={first}
          scrollRef={i === lastUserIndex ? lastUserRef : undefined}
          time={typeof m.at === 'number' ? clockTime(m.at, locale) : undefined}
          read={read}
          entering={i >= baseline.current.count}
          onReply={onReply}
          onJump={quoted >= 0 ? () => jumpTo(quoted) : undefined}
          highlight={highlight}
        />
      );
      return;
    }
    rows.push(
      <AssistantReply
        key={i}
        message={m}
        index={i}
        first={first}
        entering={i >= baseline.current.count}
        onReply={onReply}
        highlight={highlight}
        isStreaming={isSending && i === messages.length - 1}
        showActions={i === lastReplyIndex}
        access={access}
        onNavigate={onNavigate}
        onStartTour={onStartTour}
        onRate={onRate}
        onCloseRating={onCloseRating}
        host={host?.index === i ? host : undefined}
        sending={isSending}
        localDraft={m.local?.link === 'add_screen' ? draftFor(messages, m.local.card) : undefined}
      />
    );
  });

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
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
        <TimeSpace />
      </Bubble>
      {suggestions.length > 0 && (
        <QuickReplies
          variant="chips"
          label={t('ai.try_asking')}
          items={suggestions.map((q) => ({ key: q.id, label: t(q.textKey), onClick: () => onAsk(t(q.textKey)) }))}
        />
      )}

      {rows}

      {typing && <TypingBubble label={progress?.tool ? t(progressKeyFor(progress.tool)) : undefined} />}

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
    {down.away && <ScrollDownButton unseen={down.unseen} onClick={() => { followRef.current = true; down.toEnd(); }} />}
    </div>
  );
}
