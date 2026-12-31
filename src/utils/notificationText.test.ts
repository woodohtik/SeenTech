import { describe, it, expect } from 'vitest';
import i18next from 'i18next';
import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import ur from '../i18n/locales/ur.json';
import { notificationText, notificationRecord } from './notificationText';

// seen-live-audit-round3-2026-12-03-task.md N1: a notification was stored as
// finished text in the language of whoever created it, so the Urdu dashboard
// read «Inventory Alert: …» (English) and «تنبيه عملية حساسة» (Arabic). New
// notifications are stored by kind and data, and written in the reader's
// language when shown; old rows show their stored text as before.
const tFor = async (lng: string) => {
  const i18n = i18next.createInstance();
  await i18n.init({ lng, resources: { ar: { translation: ar }, en: { translation: en }, ur: { translation: ur } }, interpolation: { escapeValue: false } });
  return i18n.t.bind(i18n);
};

describe('notificationText', () => {
  it('a low-stock notice created in English reads in Urdu for an Urdu reader', async () => {
    const tEn = await tFor('en');
    const row = notificationRecord('low_stock', { item: 'شماغ تجربة', qty: 5, unit: 'قطعة', threshold: 10 }, tEn);
    expect(row.title).toContain('Inventory Alert');
    const tUr = await tFor('ur');
    const shown = notificationText(row, tUr);
    expect(shown.title).not.toMatch(/Inventory Alert|تنبيه المخزون/);
    expect(shown.title).toContain('شماغ تجربة');
    expect(shown.message).toContain('5');
  });

  it('a sensitive-operation notice reads in the reader\'s language', async () => {
    const row = notificationRecord('sensitive_operation', { staff: 'سعيد', action: 'delete_invoice', details: 'INV-22' }, await tFor('ar'));
    const shown = notificationText(row, await tFor('ur'));
    expect(shown.title).not.toContain('تنبيه عملية حساسة');
    expect(shown.message).toContain('سعيد');
    expect(shown.message).toContain('INV-22');
    expect(shown.message).not.toContain('حذف فاتورة');
  });

  it('a new-order notice without a customer names the walk-in customer in the reader\'s language', async () => {
    const row = notificationRecord('new_order', { number: 22, customer: '', amount: 150 }, await tFor('ar'));
    const tEn = await tFor('en');
    const shown = notificationText(row, tEn);
    expect(shown.message).toContain('22');
    expect(shown.message).toContain(tEn('pos.walk_in_customer'));
  });

  it('an old row with no kind keeps its stored text', async () => {
    const old = { title: 'Inventory Alert: X', message: 'Only 1 left', metadata: { item_id: 'i1' } };
    expect(notificationText(old, await tFor('ur'))).toEqual({ title: 'Inventory Alert: X', message: 'Only 1 left' });
  });

  it('every kind has its words in every language', async () => {
    for (const lng of ['ar', 'en', 'ur']) {
      const t = await tFor(lng);
      for (const kind of ['low_stock', 'sensitive_operation', 'new_order', 'deposit_skipped', 'zatca_cert_expiry', 'subscription_renewal'] as const) {
        const shown = notificationText(notificationRecord(kind, { item: 'x', qty: 1, threshold: 2, staff: 's', action: 'manual_price_edit', details: 'd', number: 1, customer: 'c', amount: 1, days: 3 }, t), t);
        expect(shown.title, `${lng} ${kind}`).not.toMatch(/^(dashboard|notifications|orders)\./);
        expect(shown.message, `${lng} ${kind}`).not.toMatch(/^(dashboard|notifications|orders)\./);
      }
    }
  });
});
