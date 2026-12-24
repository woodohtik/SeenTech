import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { useDirection } from '../../lib/direction';
import { Composer } from './Composer';
import { MessageList, type RateReply } from './MessageList';
import { HistoryView } from './HistoryView';
import type { ConversationSummary } from './useAssistantChat';
import type { AssistantAccess } from './catalog';
import type { ChatMessage, ChatNotice, ChatProgress } from './types';
import { REMAINING_WARNING_AT } from './useAssistantChat';
import { assistantWidthCss } from '../../lib/shellLayout';
import { ChatHeader } from './chat/ChatHeader';
import { SalemProfile } from './chat/SalemProfile';
import { wallpaperStyle } from './chat/chatWallpaper';
import { AttachButton } from './inventory/AttachButton';
import { ReplyBar } from './chat/ReplyBar';
import { ChatSearchBar, useChatSearch } from './chat/ChatSearchBar';
import type { ReplyTarget } from './chat/useMessageActions';
import type { CardOutcomeHandler } from './inventory/InventoryActionCard';
import './chat/salem.css';

/** Subscribes to a media query; false where matchMedia does not exist. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false),
    () => false
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
/** The history entry a full-screen chat adds, so the phone's back button closes it. */
const BACK_MARK = 'salemChat';

export interface AssistantPanelProps {
  /** Decided by the shell from the window's width (lib/shellLayout.ts). */
  mode: 'sheet' | 'overlay' | 'docked';
  onClose: () => void;
  /** Already false where the wide size is not offered. */
  expanded: boolean;
  onToggleExpanded: () => void;
  userName?: string;
  pathname: string;
  access: AssistantAccess;
  messages: ChatMessage[];
  isSending: boolean;
  progress: ChatProgress | null;
  notice: ChatNotice | null;
  input: string;
  onInputChange: (value: string) => void;
  /** extra.quote: the message being replied to (seen-salem-chat-round2-task.md, item 3). */
  onSend: (text?: string, extra?: Pick<ChatMessage, 'quote'>) => void;
  onStop: () => void;
  onRetry: () => void;
  onNewConversation: () => void;
  onStartTour: (topic: string) => void;
  /** Messages left today, or null when there is no limit. */
  remainingToday?: number | null;
  onRate: RateReply;
  onCloseRating: (id: string) => void;
  conversationId: string;
  onListConversations: () => Promise<ConversationSummary[]>;
  onOpenConversation: (id: string) => Promise<void>;
  onDeleteConversation: (id: string) => Promise<void>;
  /** seen-salem-actions-inventory-task.md: a draft card's outcome, and sending an attached file's summary. */
  onCardOutcome?: CardOutcomeHandler;
  onSendAttachment?: (summary: string, extra: Pick<ChatMessage, 'attachment'>) => boolean | void;
  /** Kept for the shell's props; the conversation itself is the live region now. */
  announcement?: string;
}

/**
 * Salem's chat (seen-assistant-salem-chat-task.md): the chat apps' layout -- Salem's header,
 * the messages on a tailoring pattern, the round message box -- with his profile and the
 * past conversations in the same place.
 *
 * Where it sits (item 12):
 *   under 1024px  the whole screen, like opening a chat; the arrow and the phone's back close it
 *   overlay       a side panel over the page and a cover, where sitting beside the page
 *                 would leave it under 960px -- the page keeps its width
 *   docked        the same panel beside the page; Layout gives it the room
 * The full screen and the overlay are modal (Tab kept inside, Escape closes them); the docked
 * panel is not -- the page beside it stays in use.
 */
export function AssistantPanel(props: AssistantPanelProps) {
  const {
    mode, onClose, expanded, onToggleExpanded, userName, pathname, access, messages, isSending, progress, notice,
    input, onInputChange, onSend, onStop, onRetry, onNewConversation, onStartTour, remainingToday, onRate, onCloseRating,
    conversationId, onListConversations, onOpenConversation, onDeleteConversation, onCardOutcome, onSendAttachment,
  } = props;
  // Phase 4: the paperclip only for someone allowed to add items (inventory.create).
  const canAttach = Boolean(onSendAttachment) && access.can('inventory.create');
  const [view, setView] = useState<'chat' | 'history' | 'profile'>('chat');
  const { t } = useTranslation();
  const { dir, isRtl } = useDirection();
  const reduceMotion = useReducedMotion();
  const wide = useMediaQuery('(min-width: 1024px)');
  const fullScreen = mode === 'sheet' || !wide;
  const isModal = fullScreen || mode !== 'docked';
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const returnToProfileButton = useRef(false);
  // Round 2: the message being replied to, and the search in this conversation.
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const search = useChatSearch(messages);
  const startReply = useCallback((target: ReplyTarget) => { setReplyTo(target); inputRef.current?.focus(); }, []);
  useEffect(() => { setReplyTo(null); search.close(); }, [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Escape and the phone's back button close the innermost first: a menu, the search, the reply, then the chat.
  const layers = useRef({ search, replyTo });
  layers.current = { search, replyTo };
  const closeLayer = useCallback((): boolean => {
    const menu = panelRef.current?.querySelector('[data-chat-menu]');
    if (menu) { menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; }
    if (layers.current.search.open) { layers.current.search.close(); inputRef.current?.focus(); return true; }
    if (layers.current.replyTo) { setReplyTo(null); inputRef.current?.focus(); return true; }
    return false;
  }, []);

  // Focus goes into the message box when the chat opens, and back to it from the list.
  useEffect(() => {
    if (view !== 'chat') return;
    if (returnToProfileButton.current) {
      returnToProfileButton.current = false;
      profileButtonRef.current?.focus();
      return;
    }
    const id = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => window.clearTimeout(id);
  }, [view]);

  // Full screen: one history entry, so the phone's back button closes the chat as it closes
  // any open chat (item 12). Not pushed twice when React runs the effect again.
  // Closed another way (a guided tour, a link followed from a reply), the entry goes too, or the
  // back button would need one press more: after the cleanup, unless the chat is still there
  // (React running the effect again) or the page has moved on to another entry.
  const alive = useRef(false);
  const steppedBack = useRef(false);
  useEffect(() => {
    if (!fullScreen) return;
    alive.current = true;
    if (!window.history.state?.[BACK_MARK]) window.history.pushState({ ...window.history.state, [BACK_MARK]: true }, '');
    const onPop = () => {
      if (closeLayer()) { window.history.pushState({ ...window.history.state, [BACK_MARK]: true }, ''); return; }
      steppedBack.current = true; onClose();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      alive.current = false;
      window.removeEventListener('popstate', onPop);
      window.setTimeout(() => {
        if (!alive.current && !steppedBack.current && window.history.state?.[BACK_MARK]) {
          steppedBack.current = true;
          window.history.back();
        }
      }, 0);
    };
  }, [fullScreen, onClose, closeLayer]);

  const close = useCallback(() => {
    // Our own history entry goes with the chat; the popstate that follows closes nothing more.
    if (fullScreen && !steppedBack.current && window.history.state?.[BACK_MARK]) {
      steppedBack.current = true;
      window.history.back();
    }
    onClose();
  }, [fullScreen, onClose]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Docked beside the page, Escape pressed in the page (a window open
        // there) is the page's: leave it to close that window.
        if (!isModal && panelRef.current && !panelRef.current.contains(e.target as Node)) return;
        e.stopPropagation();
        if (view !== 'chat') { returnToProfileButton.current = view === 'profile'; setView('chat'); return; }
        if (closeLayer()) return;
        close();
        return;
      }
      // Modal: Tab stays inside. Beside the page it does not.
      if (e.key !== 'Tab' || !isModal || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!panelRef.current.contains(active)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isModal, close, view, closeLayer]);

  // Following a link while the chat covers the page: close it, so the page shows. Docked, it stays.
  const handleNavigate = useCallback(() => { if (isModal) onClose(); }, [isModal, onClose]); // stable: the reply list is memoized
  const handleAsk = (text: string) => { onSend(text); inputRef.current?.focus(); };
  const backToChat = () => { returnToProfileButton.current = true; setView('chat'); };

  const transition = reduceMotion ? { duration: 0 } : { duration: 0.3, ease: [0.2, 0.8, 0.2, 1] as const };
  // It slides in from the side away from the sidebar: inline-end, which is the left in RTL.
  const offscreen = { x: isRtl ? '-100%' : '100%' };
  const width = assistantWidthCss(expanded);
  // Out of messages: from a refusal just now, or from the counts read on opening.
  const limitMessage = notice?.kind === 'limit'
    ? (notice.message || t('ai.limit_strip'))
    : remainingToday === 0 ? t('ai.limit_strip') : null;
  const remainingNote = typeof remainingToday === 'number' && remainingToday > 0 && remainingToday <= REMAINING_WARNING_AT
    ? t('ai.remaining_today', { count: remainingToday })
    : null;
  const conversationTitle = messages.find((m) => m.role === 'user')?.content.split('\n')[0].slice(0, 80) || t('ai.name');

  return (
    <div dir={dir} data-assistant-mode={mode} className={cn('fixed z-50', isModal ? 'inset-0' : 'inset-y-0 end-0')}>
      {isModal && !fullScreen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={transition}
          onClick={close}
          aria-hidden="true"
          className="absolute inset-0 bg-[rgba(14,42,66,0.4)]"
        />
      )}

      <motion.div
        ref={panelRef}
        id="seen-assistant-panel"
        role="dialog"
        aria-modal={isModal}
        aria-label={t('ai.name')}
        data-salem=""
        data-full-screen={fullScreen ? '' : undefined}
        initial={offscreen}
        animate={{ x: 0 }}
        exit={offscreen}
        transition={transition}
        style={fullScreen ? undefined : { width, maxWidth: '100vw' }}
        className={cn(
          'flex flex-col bg-[var(--sc-chat)]',
          fullScreen
            ? 'absolute inset-0 w-full h-[100dvh]'
            : cn('h-full border-s border-border', mode === 'overlay' && 'absolute inset-y-0 end-0 shadow-[0_12px_32px_rgba(14,42,66,.16),0_2px_6px_rgba(14,42,66,.08)]')
        )}
      >
        {view === 'profile' ? (
          <SalemProfile
            conversationId={conversationId}
            conversationTitle={conversationTitle}
            hasMessages={messages.length > 0}
            remainingToday={remainingToday}
            onBack={backToChat}
            onNewConversation={() => { onNewConversation(); setView('chat'); }}
            onShowHistory={() => setView('history')}
            onListConversations={onListConversations}
            onDeleteConversation={onDeleteConversation}
          />
        ) : (
          <>
            {search.open && view === 'chat' ? <ChatSearchBar search={{ ...search, close: () => { search.close(); inputRef.current?.focus(); } }} /> : <ChatHeader
              onSearch={() => { setView('chat'); search.start(); }}
              phone={fullScreen}
              typing={isSending}
              onClose={close}
              onOpenProfile={() => setView('profile')}
              profileButtonRef={profileButtonRef}
              historyOpen={view === 'history'}
              onToggleHistory={() => setView((v) => (v === 'history' ? 'chat' : 'history'))}
              onNewConversation={() => { onNewConversation(); setView('chat'); }}
              newDisabled={messages.length === 0 && !notice && view === 'chat'}
              canExpand={wide}
              expanded={expanded}
              onToggleExpanded={onToggleExpanded}
            />}

            {view === 'history' ? (
              <HistoryView
                currentId={conversationId}
                onList={onListConversations}
                onOpen={onOpenConversation}
                onDelete={onDeleteConversation}
                onDone={() => setView('chat')}
              />
            ) : (
              // One pattern behind the messages and the box; it stays put while the messages scroll.
              <div data-salem-wall="" style={wallpaperStyle} className="flex-1 min-h-0 flex flex-col">
                <MessageList
                  messages={messages}
                  isSending={isSending}
                  progress={progress}
                  notice={notice}
                  access={access}
                  onAsk={handleAsk}
                  onRetry={onRetry}
                  onNavigate={handleNavigate}
                  onStartTour={onStartTour}
                  onRate={onRate}
                  onCloseRating={onCloseRating}
                  onCardOutcome={onCardOutcome}
                  userName={userName}
                  pathname={pathname}
                  limitMessage={limitMessage}
                  remainingNote={remainingNote}
                  onReply={limitMessage ? undefined : startReply}
                  search={search.open ? { query: search.query, at: search.at } : undefined}
                />
                {replyTo && <ReplyBar target={replyTo} onCancel={() => { setReplyTo(null); inputRef.current?.focus(); }} />}
                <Composer
                  value={input}
                  onChange={onInputChange}
                  onSend={() => {
                    if (!input.trim() || isSending) return;
                    onSend(undefined, replyTo ? { quote: replyTo } : undefined);
                    setReplyTo(null);
                  }}
                  onStop={onStop}
                  isSending={isSending}
                  limitMessage={limitMessage}
                  inputRef={inputRef}
                  attach={canAttach && onSendAttachment ? <AttachButton onSend={onSendAttachment} disabled={isSending} /> : undefined}
                />
              </div>
            )}
          </>
        )}
      </motion.div>
    </div>
  );
}
