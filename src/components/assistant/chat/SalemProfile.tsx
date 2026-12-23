import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ChevronLeft, Clock, History, Lock, MessageCircle, Plus, Sparkle, Trash2 } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { useConfirm } from '../../../contexts/ConfirmContext';
import type { ConversationSummary } from '../types';
import { SalemAvatar } from './SalemAvatar';

export interface SalemProfileProps {
  conversationId: string;
  /** The open conversation's first question, for the confirmation. */
  conversationTitle: string;
  hasMessages: boolean;
  /** Messages left today, or null when there is no limit. */
  remainingToday: number | null | undefined;
  onBack: () => void;
  onNewConversation: () => void;
  onShowHistory: () => void;
  onListConversations: () => Promise<ConversationSummary[]>;
  onDeleteConversation: (id: string) => Promise<void>;
}

const CARD = '!rounded-[16px] bg-[var(--sc-tile)]';

function InfoRow({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <li className="min-h-[72px] flex items-center gap-6 px-4 py-3">
      <span className="shrink-0 text-[var(--sc-muted)]">{icon}</span>
      <span className="min-w-0 flex flex-col">
        <span className="text-[16px] leading-[22px]">{title}</span>
        <span className="text-[14px] leading-[20px] text-[var(--sc-muted)]">{text}</span>
      </span>
    </li>
  );
}

/**
 * Salem's profile (seen-assistant-salem-chat-task.md, item 15), laid out like a chat app's
 * contact info: on a light grey ground, the picture (120px), «سالم» and «مساعد ذكي في سين»,
 * three buttons, then white cards with 16px corners, 12px apart -- the short note, the past
 * conversations, what Salem sees, and «مسح المحادثة». Nothing Seen does not have.
 */
export function SalemProfile(props: SalemProfileProps) {
  const {
    conversationId, conversationTitle, hasMessages, remainingToday, onBack, onNewConversation, onShowHistory,
    onListConversations, onDeleteConversation,
  } = props;
  const { t } = useTranslation();
  const { confirm } = useConfirm();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // The focus goes to «سالم» when the profile opens.
  useEffect(() => { headingRef.current?.focus(); }, []);

  useEffect(() => {
    let cancelled = false;
    onListConversations().then((list) => { if (!cancelled) setCount(list.length); }, () => {});
    return () => { cancelled = true; };
  }, [onListConversations]);

  const clear = async () => {
    const ok = await confirm({
      title: t('ai.history_delete_title'),
      description: t('ai.history_delete_confirm', { title: conversationTitle }),
      confirmLabel: t('ai.history_delete'),
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setFailed(false);
    try {
      await onDeleteConversation(conversationId); // the open one: a new conversation starts
      onBack();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const actions = [
    { key: 'chat', label: t('ai.profile_chat'), icon: <MessageCircle size={24} aria-hidden="true" />, onClick: onBack },
    { key: 'new', label: t('ai.profile_new'), icon: <Plus size={24} aria-hidden="true" />, onClick: onNewConversation },
    { key: 'history', label: t('ai.profile_history'), icon: <History size={24} aria-hidden="true" />, onClick: onShowHistory },
  ];

  return (
    <div data-salem-profile="" className="flex-1 min-h-0 overflow-y-auto bg-[var(--sc-profile)] text-[var(--sc-ink)] pb-[calc(12px+env(safe-area-inset-bottom))]">
      <div className="h-[52px] flex items-center px-1">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('ai.profile_back')}
          title={t('ai.profile_back')}
          className="w-11 h-11 inline-flex items-center justify-center !rounded-full hover:bg-black/5"
        >
          <ArrowRight size={24} className="ltr:-scale-x-100" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-col items-center px-3">
        <SalemAvatar size={120} />
        <h2 ref={headingRef} tabIndex={-1} className="m-0 mt-4 font-sans text-[24px] leading-[32px] font-normal outline-none">
          {t('ai.name')}
        </h2>
        <p className="m-0 text-[16px] leading-[24px] text-[var(--sc-muted)]">{t('ai.profile_subtitle')}</p>
        <div className="mt-5 w-full grid grid-cols-3 gap-3">
          {actions.map((a) => (
            <button
              key={a.key}
              type="button"
              data-profile-card=""
              onClick={a.onClick}
              className={cn(CARD, 'h-[68px] flex flex-col items-center justify-center gap-1 text-[var(--sc-accent)] text-[14px] hover:brightness-95')}
            >
              {a.icon}
              <span>{a.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 mx-3 flex flex-col gap-3">
        <p data-profile-card="" className={cn(CARD, 'm-0 px-4 py-4 text-[16px] leading-[26px]')}>{t('ai.profile_about')}</p>

        <button
          type="button"
          data-profile-card=""
          onClick={onShowHistory}
          className={cn(CARD, 'min-h-14 flex items-center justify-between gap-3 px-4 text-[16px] hover:brightness-95')}
        >
          <span className="text-[var(--sc-muted)]">{t('ai.history_title')}</span>
          <span className="inline-flex items-center gap-3 text-[var(--sc-muted)] tabular-nums">
            {count !== null && <span>{count}</span>}
            <ChevronLeft size={20} className="ltr:-scale-x-100" aria-hidden="true" />
          </span>
        </button>

        <ul data-profile-card="" className={cn(CARD, 'm-0 p-0 list-none py-1')}>
          <InfoRow icon={<Lock size={24} aria-hidden="true" />} title={t('ai.profile_own_shop')} text={t('ai.profile_own_shop_note')} />
          <InfoRow icon={<Sparkle size={24} aria-hidden="true" />} title={t('ai.profile_ai')} text={t('ai.profile_ai_note')} />
          {typeof remainingToday === 'number' && (
            <InfoRow icon={<Clock size={24} aria-hidden="true" />} title={t('ai.profile_today')} text={t('ai.profile_remaining', { count: remainingToday })} />
          )}
        </ul>

        {failed && <p role="alert" className="m-0 px-4 text-[14px] text-[var(--sc-danger)]">{t('ai.history_error')}</p>}

        {hasMessages && (
          <button
            type="button"
            data-profile-card=""
            onClick={() => void clear()}
            disabled={busy}
            className={cn(CARD, 'min-h-14 flex items-center gap-6 px-4 text-[16px] text-[var(--sc-danger)] hover:brightness-95 disabled:opacity-60')}
          >
            <Trash2 size={24} aria-hidden="true" />
            <span>{t('ai.profile_clear')}</span>
          </button>
        )}
      </div>
    </div>
  );
}
