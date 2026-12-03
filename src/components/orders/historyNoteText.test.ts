import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { historyNoteText, SYSTEM_NOTES } from './historyNoteText';

// seen-live-audit-round5-2026-12-03-task.md, N3: the status history kept the
// writer's words -- «عربون عند إنشاء الطلب», «تغيير الحالة إلى تسليم جزئي» --
// in Arabic for an Urdu or English reader. The app's own notes are shown in
// the reader's language; a note a person typed stays as typed.
const t = ((k: string, o?: Record<string, unknown>) => (o?.status ? `${k}:${o.status}` : k)) as any;

describe('historyNoteText', () => {
  it('shows the app\'s own notes in the reader\'s language, whatever the writer\'s', () => {
    expect(historyNoteText('عربون عند إنشاء الطلب', 'measurements_taken', t, () => 'x')).toBe('orders.deposit_note');
    expect(historyNoteText('Order created', 'measurements_taken', t, () => 'x')).toBe('orders.order_created_note');
    expect(historyNoteText('تغيير الحالة إلى تسليم جزئي', 'partial_delivered', t, () => 'PARTIAL')).toBe('orders.status_change_note:PARTIAL');
  });

  it('keeps a note someone typed', () => {
    expect(historyNoteText('العميل يبي الكبك أعرض', 'cutting', t, () => 'x')).toBe('العميل يبي الكبك أعرض');
  });

  it('knows the same words the translations use', () => {
    for (const l of ['ar', 'en', 'ur'] as const) {
      const o = JSON.parse(readFileSync(`src/i18n/locales/${l}.json`, 'utf8')).orders;
      expect(SYSTEM_NOTES[l].order_created_note, l).toBe(o.order_created_note);
      expect(SYSTEM_NOTES[l].deposit_note, l).toBe(o.deposit_note);
      expect(SYSTEM_NOTES[l].status_change_note, l).toBe(o.status_change_note);
    }
  });
});
