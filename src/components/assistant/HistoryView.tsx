import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoaderCircle } from 'lucide-react';
import { localeOf } from '../../lib/direction';
import { useConfirm } from '../../contexts/ConfirmContext';
import { HistoryRow } from './chat/HistoryRow';
import { relativeDay, clockTime } from './formatters';
import type { ConversationSummary } from './useAssistantChat';

export interface HistoryViewProps {
  currentId: string;
  onList: () => Promise<ConversationSummary[]>;
  onOpen: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  /** Back to the conversation, after opening one or with nothing chosen. */
  onDone: () => void;
}

/** The person's past conversations (2-4): open one, or delete it. */
export function HistoryView({ currentId, onList, onOpen, onDelete, onDone }: HistoryViewProps) {
  const { t, i18n } = useTranslation();
  const { confirm } = useConfirm();
  const locale = localeOf(i18n.language);
  const [items, setItems] = useState<ConversationSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionFailed, setActionFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setItems(await onList());
    } catch {
      setFailed(true);
    }
  }, [onList]);

  useEffect(() => { void load(); }, [load]);

  const when = (iso: string) => {
    const day = relativeDay(iso, locale);
    if (!day) return '';
    const dayText = 'text' in day ? day.text : t(`ai.day.${day.kind}`);
    return day.kind === 'today' ? clockTime(new Date(iso).getTime(), locale) : dayText;
  };

  const open = async (id: string) => {
    setBusyId(id);
    setActionFailed(false);
    try {
      await onOpen(id);
      onDone();
    } catch {
      setActionFailed(true);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (item: ConversationSummary) => {
    const ok = await confirm({
      title: t('ai.history_delete_title'),
      description: t('ai.history_delete_confirm', { title: item.title }),
      confirmLabel: t('ai.history_delete'),
      danger: true,
    });
    if (!ok) return;
    setBusyId(item.id);
    setActionFailed(false);
    try {
      await onDelete(item.id);
      setItems((prev) => (prev || []).filter((c) => c.id !== item.id));
    } catch {
      setActionFailed(true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    // A list of conversations, as the chat apps show them (seen-assistant-salem-chat-task.md, item 11):
    // the first question, the last time and the last message (round 2, phase 4).
    <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--sc-tile,var(--surface))] text-[var(--sc-ink,var(--content))] px-4 sm:px-5 pt-4 pb-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-base font-bold text-content">{t('ai.history_title')}</h3>
        <button
          type="button"
          onClick={onDone}
          className="min-h-11 px-3 rounded-[12px] text-sm font-semibold text-brand hover:bg-surface-muted"
        >
          {t('ai.history_back')}
        </button>
      </div>
      <p className="m-0 text-sm text-content-muted">{t('ai.history_note')}</p>

      {(failed || actionFailed) && (
        <div role="alert" className="rounded-[12px] bg-warning/10 p-3 flex items-center justify-between gap-2 text-sm text-content">
          <span>{t('ai.history_error')}</span>
          {failed && (
            <button type="button" onClick={() => void load()} className="min-h-11 px-3 rounded-[12px] font-semibold text-brand hover:bg-surface">
              {t('common.retry', 'إعادة المحاولة')}
            </button>
          )}
        </div>
      )}

      {!items && !failed && (
        <div role="status" className="flex items-center gap-2 text-sm text-content-muted">
          <LoaderCircle size={20} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          <span>{t('ai.history_loading')}</span>
        </div>
      )}

      {items && items.length === 0 && <p className="m-0 text-[15px] text-content-muted">{t('ai.history_empty')}</p>}

      {items && items.length > 0 && (
        <ul className="m-0 p-0 list-none flex flex-col">
          {items.map((item) => (
            <HistoryRow
              key={item.id}
              item={item}
              current={item.id === currentId}
              when={when(item.updatedAt)}
              busy={busyId === item.id}
              disabled={busyId !== null}
              onOpen={() => void open(item.id)}
              onDelete={() => void remove(item)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
