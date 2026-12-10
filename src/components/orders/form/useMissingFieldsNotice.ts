import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { TFunction } from 'i18next';
import { useToast } from '../../../contexts/ToastContext';

/** The new order's fields still missing, by name, as «يرجى إكمال الحقول التالية…» lists them. Moved as it was from TailoringOrderForm. */
export function missingFields(formErrors: any, t: TFunction | ((key: string, options?: any) => string)): string[] {
    const missing: string[] = [];
    if (formErrors.customerId) missing.push(t('common.customer'));
    if (formErrors.deliveryDate) missing.push(t('orders.expected_delivery_date'));
    if (Array.isArray(formErrors.items)) {
      formErrors.items.forEach((itemErr: any, idx: number) => {
        if (!itemErr) return;
        const field = (key: string) => t('orders.missing_item_field', { field: t(key), index: idx + 1 });
        if (itemErr.garmentType) missing.push(field('orders.item_type'));
        if (itemErr.fabric) missing.push(field('orders.fabric'));
        if (itemErr.price) missing.push(field('orders.piece_price'));
        if (itemErr.quantity) missing.push(field('orders.quantity_pieces'));
      });
    } else if (formErrors.items) {
      missing.push(t('orders.required_items'));
    }
    return missing;
}

/** What is still missing, as one key: '' when nothing is, '*' when something is but has no name of its own. */
const keyOf = (errors: any, t: TFunction | ((key: string, options?: any) => string)) =>
  !errors || Object.keys(errors).length === 0 ? '' : (missingFields(errors, t).join('\n') || '*');

/**
 * «يرجى إكمال الحقول التالية…» (seen-order-invoice-partial-payment-task.md, phase 4): it used to stay on screen
 * after the fields were fixed, after the order was saved, and on the orders list. Now it is the form's own
 * error: a fixed field takes its name out of it, the last one takes it away, and so do a successful save and
 * leaving the order's page.
 */
export function useMissingFieldsNotice(errors: any, t: TFunction | ((key: string, options?: any) => string)) {
  const { formError, clearFormErrors } = useToast();
  const shown = useRef<string | null>(null);
  // The form's errors reach its render a little after the save's own: until they match what is shown,
  // a render still holds the errors from before (none, the first time) and says nothing about a fix.
  const synced = useRef(false);
  const latest = useRef(errors);
  latest.current = errors;
  const show = useCallback((key: string, fromForm = false) => {
    clearFormErrors?.();
    shown.current = key || null;
    synced.current = fromForm;
    if (!key) return;
    const list = key === '*' ? [] : key.split('\n');
    formError(list.length > 0
      ? t('orders.complete_following_fields', { fields: list.join(t('common.list_separator')) })
      : t('orders.fill_required_fields'));
  }, [clearFormErrors, formError, t]);

  // Worked out only while the notice is up: what the person has fixed since.
  const now = shown.current === null ? null : keyOf(errors, t);
  useEffect(() => {
    if (now === null) return;
    if (now === shown.current) { synced.current = true; return; }
    if (synced.current) show(now, true);
  }, [now, show]);

  // Leaving the order's page takes it away.
  const clearRef = useRef(clearFormErrors);
  clearRef.current = clearFormErrors;
  useEffect(() => () => { if (shown.current !== null) clearRef.current?.(); }, []);

  const notify = useCallback((formErrors: any) => {
    const key = keyOf(formErrors, t) || '*';
    show(key, keyOf(latest.current, t) === key);
  }, [show, t]);
  return useMemo(() => ({ notify }), [notify]);
}
