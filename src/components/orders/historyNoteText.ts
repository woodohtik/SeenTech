import type { TFunction } from 'i18next';

/**
 * The app's own notes in an order's status history, as each language writes
 * them (src/i18n/locales/*.json, kept equal by historyNoteText.test.ts). They
 * are saved in the writer's language; the reader sees them in theirs
 * (seen-live-audit-round5-2026-12-03-task.md, N3). Only the active language's
 * translations are loaded, so the other languages' words are kept here.
 */
export const SYSTEM_NOTES = {
  ar: { order_created_note: 'تم إنشاء الطلب', deposit_note: 'عربون عند إنشاء الطلب', status_change_note: 'تغيير الحالة إلى {{status}}' },
  en: { order_created_note: 'Order created', deposit_note: 'Deposit at order creation', status_change_note: 'Status changed to {{status}}' },
  ur: { order_created_note: 'آرڈر بنا دیا گیا', deposit_note: 'آرڈر بناتے وقت ایڈوانس', status_change_note: 'اسٹیٹس {{status}} میں تبدیل کر دیا گیا' },
} as const;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A history entry's note for the reader; `statusLabel` names the entry's status in the reader's language. */
export function historyNoteText(note: string | null | undefined, status: string, t: TFunction, statusLabel: (status: string) => string): string {
  const n = (note || '').trim();
  if (!n) return '';
  for (const words of Object.values(SYSTEM_NOTES)) {
    if (n === words.order_created_note) return t('orders.order_created_note');
    if (n === words.deposit_note) return t('orders.deposit_note');
    const [before, after] = words.status_change_note.split('{{status}}');
    if (new RegExp(`^${escape(before)}.+${escape(after)}$`).test(n)) return t('orders.status_change_note', { status: statusLabel(status) });
  }
  return n;
}
