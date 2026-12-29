import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AssistantMode } from '../lib/shellLayout';
import { AnimatePresence } from 'motion/react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { startTargetedTour } from '../lib/tourEvents';
import { SalemAvatar } from './assistant/chat/SalemAvatar';
import { AssistantPanel } from './assistant/AssistantPanel';
import { isAssistantAdminRole, pageKeyForPath, type AssistantAccess } from './assistant/catalog';
import { useAssistantChat } from './assistant/useAssistantChat';
import { useResumeConversation } from './assistant/useResumeConversation';
import { showsAssistantLauncher, useAssistantStatus } from './assistant/useAssistantStatus';
import { AssistantOptInNotice } from './assistant/AssistantOptIn';
import type { ChatMessage } from './assistant/types';
import { CardFlowContext } from './assistant/inventory/useCardFlow';
import { chatScope } from './assistant/chatIds';
import { isNudge, keepingNudges, useSalemNudges } from './assistant/nudges/useSalemNudges';
import { useNudgeBadge } from './assistant/nudges/nudgeStore';
import { NudgeCount, NudgePreview } from './assistant/nudges/NudgeMarks';

interface SeenAIFabProps {
  /**
   * Where the assistant sits, decided by the shell (lib/shellLayout.ts):
   * beside the page, over it, or as a bottom sheet. The shell owns "open" and
   * "wide" as well, because the sidebar's fold depends on them.
   */
  mode: AssistantMode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expanded: boolean;
  onToggleExpanded: () => void;
  userName?: string;
  userRole?: string;
  tenantId?: string | null;
  /** The employee at the device (after a PIN switch, the one now): their own chat and Salem's messages. */
  staffId?: string | null;
  /** The app's permission check, so suggestions match what this person may ask. */
  can?: (permission: string) => boolean;
  /** Told whether the launcher shows, for «المساعد» in «المبيعات»' tab bar (seen-assistant-button-sales-side-task.md). */
  onAvailableChange?: (available: boolean) => void;
}

/**
 * The assistant: a launcher in the corner and the panel it opens. The pieces
 * live in ./assistant; this file only holds what is open and wires them.
 */
export default function SeenAIFab({ mode, open: isOpen, onOpenChange, expanded, onToggleExpanded, userName, userRole, tenantId, staffId, can, onAvailableChange }: SeenAIFabProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const status = useAssistantStatus(tenantId);
  const [input, setInput] = useState('');
  const launcherRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    onOpenChange(false);
    // Focus returns to where it came from.
    window.setTimeout(() => launcherRef.current?.focus(), 0);
  }, [onOpenChange]);

  const launchGuidedTour = useCallback((topic: string) => {
    onOpenChange(false);
    window.setTimeout(() => startTargetedTour(topic), 300);
  }, [onOpenChange]);

  const chat = useAssistantChat({ storageScope: chatScope(tenantId, staffId), userName, userRole, page: pageKeyForPath(pathname), onTourRequested: launchGuidedTour });
  const messagesNow = useRef(chat.messages);
  messagesNow.current = chat.messages;
  const { addLocal } = chat.cardFlow;
  const { openConversation } = chat;
  const resume = useMemo(() => keepingNudges(openConversation, () => messagesNow.current, addLocal), [openConversation, addLocal]);

  // One conversation goes on (seen-salem-employee-task.md, phase 2): a tab with nothing (or only Salem's own
  // messages) carries on with the last one, and his messages stay after it.
  useResumeConversation({ open: isOpen && status.optedIn, empty: chat.messages.every(isNudge), list: chat.listConversations, openConversation: resume });

  const access = useMemo<AssistantAccess>(() => ({
    isAdmin: isAssistantAdminRole(userRole),
    can: (permission) => (can ? can(permission) : false),
  }), [userRole, can]);

  // The counts change with every message: re-read them when the panel opens
  // and when a reply (or a refusal) finishes.
  const { refresh } = status;
  const wasSending = useRef(false);
  useEffect(() => {
    if (wasSending.current && !chat.isSending) refresh();
    wasSending.current = chat.isSending;
  }, [chat.isSending, refresh]);
  useEffect(() => { if (isOpen) refresh(); }, [isOpen, refresh]);

  const send = useCallback((text?: string, extra?: Pick<ChatMessage, 'quote'>) => {
    // «احفظ» «عدّل» «إلغاء» typed alone while a draft's buttons show: the same as the press (seen-salem-chat-buttons-task.md).
    if (!extra?.quote && chat.cardFlow.typed(text ?? input)) { if (text === undefined) setInput(''); return; }
    if (chat.sendMessage(text ?? input, extra) && text === undefined) setInput('');
  }, [chat, input]);

  // Locked until the shop's owner turns it on (decision 15): the owner sees the
  // button and, behind it, the notice; the shop's people see it once it is on.
  const available = showsAssistantLauncher(status);
  useEffect(() => { onAvailableChange?.(available); }, [available, onAvailableChange]);
  // Salem writes first (phase 4): his messages into the chat, the count and the preview on his picture.
  const openChat = useCallback(() => onOpenChange(true), [onOpenChange]);
  useSalemNudges({ on: available && status.optedIn, open: isOpen, pathname, addLocal, onOpen: openChat });
  const badge = useNudgeBadge();
  if (!available) return null;

  return (
    <>
      {!isOpen && (
        <button
          ref={launcherRef}
          type="button"
          id="tour-ai-fab"
          data-tour="ai-fab"
          onClick={() => onOpenChange(true)}
          aria-haspopup="dialog"
          aria-label={t('ai.launcher_label')}
          // Salem's face in a 64px circle, a white 3px edge and a shadow (seen-salem-face-button-task.md); it rises
          // 3px under the mouse, and not at all for one who asked for less motion. «اسأل سالم» shows on hover and
          // on the keyboard's focus. From 1024px only: under it his face in the phone's top bar opens the chat.
          className="group relative block size-16 !rounded-full border-[3px] border-white bg-surface p-0 shadow-[0_6px_18px_rgba(14,42,66,.28)] transition-transform hover:-translate-y-[3px] focus-visible:-translate-y-[3px] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:focus-visible:translate-y-0"
        >
          <SalemAvatar size={58} className="block" />
          <NudgeCount count={badge.count} />
          <span
            aria-hidden="true"
            data-salem-tip=""
            className="pointer-events-none absolute bottom-full mb-2 end-0 whitespace-nowrap rounded-lg bg-[#0B5A7A] px-3 py-1.5 text-sm font-semibold text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
          >
            {t('ai.launcher')}
          </span>
        </button>
      )}

      {!isOpen && <NudgePreview text={badge.preview} onOpen={badge.openFromPreview} className="absolute bottom-full end-0 mb-3 w-max" />}

      {/* Before the owner has turned it on, the button opens the notice, not the assistant (decision 15). */}
      {isOpen && mode !== 'closed' && !status.optedIn && (
        <AssistantOptInNotice status={status} onClose={close} onEnabled={refresh} />
      )}

      <CardFlowContext.Provider value={chat.cardFlow}>
      <AnimatePresence>
        {isOpen && mode !== 'closed' && status.optedIn && (
          <AssistantPanel
            mode={mode}
            onClose={close}
            expanded={expanded}
            onToggleExpanded={onToggleExpanded}
            userName={userName}
            pathname={pathname}
            access={access}
            messages={chat.messages}
            isSending={chat.isSending}
            progress={chat.progress}
            notice={chat.notice}
            announcement={chat.announcement}
            input={input}
            onInputChange={setInput}
            onSend={send}
            onStop={chat.cancel}
            onRetry={chat.retry}
            onStartTour={launchGuidedTour}
            remainingToday={status.remaining}
            onRate={chat.rate}
            onCloseRating={chat.closeRating}
            conversationId={chat.conversationId}
            onDeleteConversation={chat.deleteConversation}
            onCardOutcome={chat.recordOutcome}
            onSendAttachment={chat.sendMessage}
          />
        )}
      </AnimatePresence>
      </CardFlowContext.Provider>
    </>
  );
}
