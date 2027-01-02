import type { TFunction } from 'i18next';

/**
 * Shop notifications are written in the reader's language when shown.
 *
 * A notification row is saved with its kind and data in `metadata`
 * ({ kind, params }); the stored title and message are kept too, in the
 * writer's language, for anything that reads the row without this helper.
 * A row without a known kind (every row saved before this) shows its stored
 * text as it always did. (seen-live-audit-round3-2026-12-03-task.md N1)
 */
export type NotificationKind = 'low_stock' | 'sensitive_operation' | 'new_order' | 'deposit_skipped' | 'zatca_cert_expiry' | 'subscription_renewal';

type Params = Record<string, string | number | null | undefined>;

interface StoredNotification {
  title: string;
  message: string;
  metadata?: { kind?: string; params?: Params } & Record<string, unknown> | null;
}

function words(kind: NotificationKind, p: Params, t: TFunction): { title: string; message: string } {
  switch (kind) {
    case 'low_stock':
      return {
        title: t('dashboard.inventory_alert_title', { item: p.item }),
        message: t('dashboard.inventory_alert_message', { item: p.item, qty: p.qty, unit: p.unit || t('inventory.unit_meters'), threshold: p.threshold }),
      };
    case 'sensitive_operation':
      return {
        title: t('notifications.sensitive_title'),
        message: t('notifications.sensitive_message', {
          staff: p.staff,
          action: t(`notifications.sensitive_action.${p.action}`, String(p.action ?? '')),
          info: p.details ?? '',
        }),
      };
    case 'new_order':
      return {
        title: t('orders.notification_new_order_title'),
        message: t('orders.notification_new_order_message', { number: p.number ?? '', customer: p.customer || t('pos.walk_in_customer'), amount: p.amount ?? 0 }),
      };
    case 'deposit_skipped':
      return {
        title: t('orders.deposit_needs_shift_title'),
        message: t('orders.deposit_skipped_on_sync', { number: p.number ?? '', customer: p.customer ?? '' }),
      };
    case 'zatca_cert_expiry':
      return {
        title: t('notifications.zatca_cert_expiry_title'),
        message: t('notifications.zatca_cert_expiry_message', { days: p.days }),
      };
    case 'subscription_renewal':
      return {
        title: t('notifications.subscription_renewal_title'),
        message: t('notifications.subscription_renewal_message', { days: p.days }),
      };
  }
}

const KINDS = new Set<string>(['low_stock', 'sensitive_operation', 'new_order', 'deposit_skipped', 'zatca_cert_expiry', 'subscription_renewal']);

/** The title and message to show for a stored notification, in the reader's language. */
export function notificationText(n: StoredNotification, t: TFunction): { title: string; message: string } {
  const kind = n.metadata?.kind;
  if (kind && KINDS.has(kind)) return words(kind as NotificationKind, n.metadata?.params || {}, t);
  return { title: n.title, message: n.message };
}

/** The fields to save for a new notification: its kind and data, and its text in the writer's language. */
export function notificationRecord(kind: NotificationKind, params: Params, t: TFunction, extra: Record<string, unknown> = {}) {
  return { ...words(kind, params, t), metadata: { ...extra, kind, params } };
}
