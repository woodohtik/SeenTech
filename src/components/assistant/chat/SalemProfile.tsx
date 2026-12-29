import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Search, Trash2 } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { useConfirm } from '../../../contexts/ConfirmContext';
import { SalemAvatar } from './SalemAvatar';
import { NudgeSwitch } from '../nudges/NudgeSwitch';

export interface SalemProfileProps {
  conversationId: string;
  /** The open conversation's first question, for the confirmation. */
  conversationTitle: string;
  hasMessages: boolean;
  onBack: () => void;
  /** «بحث»: back to the chat with its search open. */
  onSearch: () => void;
  onDeleteConversation: (id: string) => Promise<void>;
}

const CARD = '!rounded-[16px] bg-[var(--sc-tile)]';

function TextCard({ title, text }: { title: string; text: string }) {
  return (
    <div data-profile-card="" className={cn(CARD, 'px-4 py-3')}>
      <p className="m-0 text-[14px] leading-[20px] text-[var(--sc-muted)]">{title}</p>
      <p className="m-0 mt-1 text-[16px] leading-[26px]">{text}</p>
    </div>
  );
}

/**
 * Salem's profile (seen-assistant-salem-chat-task.md, item 15; seen-salem-employee-task.md, phase 2), like
 * the founder's picture: on a light grey ground the picture (120px), «سالم» and «مساعد ذكي في سين», «بحث»,
 * then white cards with 16px corners, 12px apart -- «نبذة», «عن سالم» (an AI from Seen, your talk with him is
 * yours, he can be wrong), and «مسح المحادثة». One conversation goes on: no new one, no past ones.
 */
export function SalemProfile(props: SalemProfileProps) {
  const { conversationId, conversationTitle, hasMessages, onBack, onSearch, onDeleteConversation } = props;
  const { t } = useTranslation();
  const { confirm } = useConfirm();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // The focus goes to «سالم» when the profile opens.
  useEffect(() => { headingRef.current?.focus(); }, []);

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
      await onDeleteConversation(conversationId); // the open one: an empty one carries on
      onBack();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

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
        <h2 ref={headingRef} tabIndex={-1} className="m-0 mt-4 text-[24px] leading-[32px] font-normal outline-none">
          {t('ai.name')}
        </h2>
        <p className="m-0 text-[16px] leading-[24px] text-[var(--sc-muted)]">{t('ai.profile_subtitle')}</p>
        <button
          type="button"
          data-profile-card=""
          onClick={onSearch}
          aria-label={t('ai.search_chat')}
          className={cn(CARD, 'mt-5 w-full h-[68px] flex flex-col items-center justify-center gap-1 text-[var(--sc-accent)] text-[14px] hover:brightness-95')}
        >
          <Search size={24} aria-hidden="true" />
          <span>{t('ai.profile_search')}</span>
        </button>
      </div>

      <div className="mt-3 mx-3 flex flex-col gap-3">
        <TextCard title={t('ai.profile_about_title')} text={t('ai.profile_about')} />
        <TextCard title={t('ai.profile_ai_title')} text={t('ai.profile_ai_note')} />
        <NudgeSwitch className={CARD} />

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
