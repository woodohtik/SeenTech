/**
 * The saves behind Salem's «أحفظه؟» (seen-salem-employee-task.md, phase 3; the draft's buttons before it). Nothing
 * is drawn: the newest draft offers its save to the chat (useCardFlow), and a yes in words runs it. The saves are
 * the add screens' own, unchanged -- createInventoryItem and writeProductImportRows, in this page, with the
 * employee's session and permissions; «حفظته لك» only once the save worked.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../../lib/supabase/client';
import { createInventoryItem } from '../../../services/inventoryCreate';
import { photoIntoForm } from './itemPhoto';
import { writeProductImportRows } from '../../../utils/productImport';
import { ownMessageOr } from '../../../lib/userFacingError';
import { useToast } from '../../../contexts/ToastContext';
import type { InventoryDraft } from '../../../shared/inventoryDraft';
import type { CardRef } from '../types';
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

interface OfferProps { card: CardRef; at: number; live: boolean }

/** Offers the save while this draft is the one that waits; the newest runner always, the offer once per card. */
function useOffer({ card, at, live }: OfferProps, save: CardRunner | null, gone: string) {
  const flow = useCardFlowContext();
  const latest = useRef(save);
  latest.current = save;
  const key = cardKey(card);
  const ready = save !== null;
  useEffect(() => {
    if (!flow || !ready) return;
    flow.offer({ card, at, live, gone, save: () => latest.current!() });
    return () => flow.offer(null);
    // card is the same draft while its key is
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow, key, at, live, gone, ready]);
}

export function OfferDraft({ draft, ...offer }: OfferProps & { draft: InventoryDraft }) {
  const { t } = useTranslation();
  const ctx = useInventoryActionContext();
  const { error: toastError } = useToast();
  const failed = useFailed();

  const save: CardRunner = async () => {
    try {
      const branches = await ctx.loadBranches();
      // A photo from the chat's camera goes with it (seen-salem-employee-task.md, phase 2): uploaded only now.
      const form = await photoIntoForm(draftToItemForm(draft, ctx.categories), ctx.tenantId);
      const { item, openingSaved } = await createInventoryItem(supabase, form, { tenantId: ctx.tenantId, branches, currentStaff: ctx.currentStaff });
      if (!openingSaved) toastError(t('inventory.opening_balance_not_saved'));
      reportCardOutcome({ tool: 'draftInventoryItem', status: 'saved', ...(item?.id ? { itemId: item.id } : {}) });
      return { reply: t('ai.inventory.reply_saved'), outcome: { status: 'saved', note: `انحفظ: ${draft.name}` } };
    } catch (err) {
      return { reply: failed(err, 'inventory.add_failed'), retry: true };
    }
  };
  useOffer(offer, save, t('ai.inventory.reply_expired'));
  return null;
}

export function OfferImport({ result, ...offer }: OfferProps & { result: ImportResult }) {
  const { t } = useTranslation();
  const ctx = useInventoryActionContext();
  const { error: toastError } = useToast();
  const failed = useFailed();
  const { file, rows } = useImportRows(result);
  const valid = useMemo(() => (rows || []).filter((r) => r.status === 'valid'), [rows]);

  const add: CardRunner = async () => {
    try {
      const branches = await ctx.loadBranches();
      const res = await writeProductImportRows(supabase, valid, branches, ctx.tenantId, t('inventory.bulk_import_row_invalid'));
      if (res.branchInventoryError) toastError(t('ai.inventory.branch_stock_failed'));
      reportCardOutcome({ tool: 'draftInventoryImport', status: 'saved', count: res.succeeded, failed: res.failures.length });
      const failures = res.failures.map((f) => ({ rowNumber: f.rowNumber, name: f.name, reason: f.reason }));
      const lines = [t('ai.inventory.reply_import_saved', { count: res.succeeded })];
      if (failures.length) {
        // Words, not a list: no dash, no colon (seen-salem-employee-task.md, how he talks).
        lines.push('', t('ai.inventory.reply_import_failures', { count: failures.length }));
        for (const f of failures) lines.push([`${t('ai.inventory.import_row')} ${f.rowNumber}`, f.name, f.reason].filter(Boolean).join('، '));
      }
      return {
        reply: lines.join('\n'),
        outcome: { status: 'saved', note: `انضاف ${res.succeeded} صنف من الملف${failures.length ? `، وما انضاف ${failures.length}` : ''}`, count: res.succeeded, failures },
      };
    } catch (err) {
      return { reply: failed(err, 'inventory.bulk_import_failed'), retry: true };
    }
  };
  // A file that is gone from the page, or has nothing to add, waits for no yes.
  useOffer(offer, file && rows && valid.length ? add : null, t('ai.inventory.reply_expired_file'));
  return null;
}
