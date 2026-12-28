/**
 * The draft's buttons, under Salem's bubble and never in it (seen-salem-chat-buttons-task.md, phase 2): «احفظ»
 * «عدّل» «إلغاء» for an item, «أضف 27 صنف» «إلغاء» for a file, as the chat's other buttons (QuickReplies).
 * The saves are the add screens' own, unchanged -- createInventoryItem and writeProductImportRows, in this page,
 * with the employee's session and permissions; each press goes through useCardFlow (one at a time, «انضاف»
 * only once the save worked).
 */
import React, { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../../lib/supabase/client';
import { createInventoryItem } from '../../../services/inventoryCreate';
import { photoIntoForm } from './itemPhoto';
import { writeProductImportRows } from '../../../utils/productImport';
import { ownMessageOr } from '../../../lib/userFacingError';
import { useToast } from '../../../contexts/ToastContext';
import { startSalemEdit } from '../../Inventory/salemEdit';
import type { InventoryDraft } from '../../../shared/inventoryDraft';
import type { CardRef, LocalMeta } from '../types';
import { QuickReplies, type QuickReply } from '../chat/QuickReplies';
import { useInventoryActionContext } from './useInventoryActionContext';
import { draftToItemForm } from './draftForm';
import { reportCardOutcome } from './reportOutcome';
import { cardKey, useCardFlowContext, type CardRunner } from './useCardFlow';
import { useImportRows, type ImportResult } from './useImportRows';

/** «ما انحفظ، جرّب مرة ثانية.» and the reason in words a person understands. */
function useFailed() {
  const { t } = useTranslation();
  return (err: unknown, fallbackKey: string) => `${t('ai.inventory.reply_failed')}\n${ownMessageOr(err, t(fallbackKey))}`;
}

/** The shown buttons; typing one's words alone presses it (task question 3). Off while Salem writes. */
function Buttons({ card, items, disabled, aliases = {} }: { card: CardRef; items: QuickReply[]; disabled: boolean; aliases?: Record<string, string> }) {
  const { t } = useTranslation();
  const flow = useCardFlowContext();
  const busy = flow?.busy === cardKey(card);
  useEffect(() => {
    if (!flow || disabled || busy) return;
    const byWords: Record<string, () => void> = {};
    for (const item of items) byWords[item.label] = item.onClick;
    for (const [words, label] of Object.entries(aliases)) if (byWords[label]) byWords[words] = byWords[label];
    flow.register(byWords);
    return () => flow.register(null);
  }, [flow, items, disabled, busy, aliases]);
  if (busy) return null;
  return <QuickReplies variant="buttons" label={t('ai.inventory.actions_label')} items={items} disabled={disabled} />;
}

export function DraftButtons({ card, draft, disabled }: { card: CardRef; draft: InventoryDraft; disabled: boolean }) {
  const { t } = useTranslation();
  const ctx = useInventoryActionContext();
  const { error: toastError } = useToast();
  const flow = useCardFlowContext();
  const failed = useFailed();

  const save: CardRunner = async () => {
    try {
      const branches = await ctx.loadBranches();
      // A photo from the chat's camera goes with it (seen-salem-employee-task.md, phase 2): uploaded only now.
      const form = await photoIntoForm(draftToItemForm(draft, ctx.categories), ctx.tenantId);
      const { item, openingSaved } = await createInventoryItem(supabase, form, { tenantId: ctx.tenantId, branches, currentStaff: ctx.currentStaff });
      if (!openingSaved) toastError(t('inventory.opening_balance_not_saved'));
      reportCardOutcome({ tool: 'draftInventoryItem', status: 'saved', ...(item?.id ? { itemId: item.id } : {}) });
      return { reply: t('ai.inventory.reply_saved', { name: draft.name }), link: 'inventory', outcome: { status: 'saved', note: `انحفظ: ${draft.name}` } };
    } catch (err) {
      return { reply: failed(err, 'inventory.add_failed'), retry: true };
    }
  };
  const cancel: CardRunner = async () => {
    reportCardOutcome({ tool: 'draftInventoryItem', status: 'cancelled' });
    return { reply: t('ai.inventory.reply_cancelled'), outcome: { status: 'cancelled', note: `ألغى الموظف المسودة: ${draft.name}` } };
  };
  // «عدّل»: Salem asks what to change; the full add screen is a button under his question (LocalLinks).
  const edit: CardRunner = async () => ({ reply: t('ai.inventory.reply_edit'), link: 'add_screen' });

  const items: QuickReply[] = [
    { key: 'save', label: t('ai.inventory.save'), onClick: () => void flow?.run(card, t('ai.inventory.save'), save) },
    { key: 'edit', label: t('ai.inventory.edit'), onClick: () => void flow?.run(card, t('ai.inventory.edit'), edit) },
    { key: 'cancel', label: t('ai.inventory.cancel'), onClick: () => void flow?.run(card, t('ai.inventory.cancel'), cancel) },
  ];
  return <Buttons card={card} items={items} disabled={disabled} />;
}

export function ImportButtons({ card, result, disabled }: { card: CardRef; result: ImportResult; disabled: boolean }) {
  const { t } = useTranslation();
  const ctx = useInventoryActionContext();
  const { error: toastError } = useToast();
  const flow = useCardFlowContext();
  const failed = useFailed();
  const { file, rows } = useImportRows(result);
  const valid = useMemo(() => (rows || []).filter((r) => r.status === 'valid'), [rows]);
  if (!file || !rows) return null;

  const add: CardRunner = async () => {
    try {
      const branches = await ctx.loadBranches();
      const res = await writeProductImportRows(supabase, valid, branches, ctx.tenantId, t('inventory.bulk_import_row_invalid'));
      if (res.branchInventoryError) toastError(t('ai.inventory.branch_stock_failed'));
      reportCardOutcome({ tool: 'draftInventoryImport', status: 'saved', count: res.succeeded, failed: res.failures.length });
      const failures = res.failures.map((f) => ({ rowNumber: f.rowNumber, name: f.name, reason: f.reason }));
      const lines = [t('ai.inventory.reply_import_saved', { count: res.succeeded })];
      if (failures.length) {
        lines.push('', t('ai.inventory.reply_import_failures', { count: failures.length }));
        for (const f of failures) lines.push(`- ${t('ai.inventory.import_row')} ${f.rowNumber}: ${f.name} (${f.reason})`);
      }
      return {
        reply: lines.join('\n'), link: 'inventory',
        outcome: { status: 'saved', note: `انضاف ${res.succeeded} صنف من الملف${failures.length ? `، وما انضاف ${failures.length}` : ''}`, count: res.succeeded, failures },
      };
    } catch (err) {
      return { reply: failed(err, 'inventory.bulk_import_failed'), retry: true };
    }
  };
  const cancel: CardRunner = async () => {
    reportCardOutcome({ tool: 'draftInventoryImport', status: 'cancelled' });
    return { reply: t('ai.inventory.reply_cancelled'), outcome: { status: 'cancelled', note: 'ألغى الموظف استيراد الملف' } };
  };
  const addLabel = t('ai.inventory.import_add', { count: valid.length });
  const items: QuickReply[] = [
    ...(valid.length ? [{ key: 'add', label: addLabel, onClick: () => void flow?.run(card, addLabel, add) }] : []),
    { key: 'cancel', label: t('ai.inventory.cancel'), onClick: () => void flow?.run(card, t('ai.inventory.cancel'), cancel) },
  ];
  // «احفظ» typed alone adds the file too (its first button).
  return <Buttons card={card} items={items} disabled={disabled} aliases={valid.length ? { [t('ai.inventory.save')]: addLabel } : {}} />;
}

/** The button under Salem's answer: «افتح المخزون», or «افتح شاشة الإضافة» after «عدّل» (task question 2). */
export function LocalLinks({ link, card, draft, onNavigate }: { link: NonNullable<LocalMeta['link']>; card: CardRef; draft?: InventoryDraft; onNavigate: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const ctx = useInventoryActionContext();
  const flow = useCardFlowContext();
  if (link === 'add_screen' && !draft) return null;
  const item: QuickReply = link === 'inventory'
    ? { key: 'inventory', label: t('ai.inventory.open_inventory'), onClick: () => { onNavigate(); navigate('/inventory'); } }
    : {
      key: 'add_screen',
      label: t('ai.inventory.open_add_screen'),
      onClick: () => {
        startSalemEdit({
          form: draftToItemForm(draft!, ctx.categories),
          onSaved: (saved) => {
            reportCardOutcome({ tool: 'draftInventoryItem', status: 'saved', ...(saved?.id ? { itemId: saved.id } : {}) });
            flow?.say(card, t('ai.inventory.reply_saved_after_edit', { name: draft!.name }), { status: 'saved', note: `انحفظ بعد التعديل: ${draft!.name}` });
          },
        });
        onNavigate();
        navigate('/inventory');
      },
    };
  return <QuickReplies variant="buttons" items={[item]} />;
}
