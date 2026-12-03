// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase/client', () => ({ supabase: {} }));

import { setVatOff } from './tenantRow';

afterEach(() => setVatOff(false));

// seen-full-live-audit-2026-12-02-task.md, M6: a shop not registered for VAT
// had its sale called «فاتورة ضريبية مبسطة (B2C)» in the sales record, and
// its product form offered «شامل الضريبة 15%».
describe('a shop not registered for VAT', () => {
  const css = readFileSync('src/index.css', 'utf8').replace(/\s+/g, ' ');

  it('the page is flagged for it, and unflagged for a registered shop', () => {
    expect(document.documentElement.classList.contains('seen-vat-off')).toBe(false);
    setVatOff(true);
    expect(document.documentElement.classList.contains('seen-vat-off')).toBe(true);
    setVatOff(false);
    expect(document.documentElement.classList.contains('seen-vat-off')).toBe(false);
  });

  it('what is only for VAT is hidden from it, and its own wording hidden from the others', () => {
    expect(css).toContain('html.seen-vat-off [data-vat-only] { display: none !important; }');
    expect(css).toContain('html:not(.seen-vat-off) [data-vat-off-only] { display: none !important; }');
  });

  it('the sales record says «فاتورة» to it, in table and cards (one label, round 4 M9)', () => {
    const src = readFileSync('src/components/SalesRecord.tsx', 'utf8');
    expect(src.split('<SaleTypeLabel order={order} t={t} />').length - 1).toBe(2);
    const both = "<span data-vat-only>{t('tax_invoices.b2c_label')}</span><span data-vat-off-only>{t('tax_invoices.plain_label')}</span>";
    expect(readFileSync('src/components/salesRecordLabels.tsx', 'utf8')).toContain(both);
    for (const lang of ['ar', 'en', 'ur']) {
      const words = JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).tax_invoices.plain_label as string;
      expect(words, lang).toBeTruthy();
      expect(words).not.toMatch(/ضريب|tax|ٹیکس/i);
    }
  });

  it('the product form\'s tax choice is only for a registered shop', () => {
    const src = readFileSync('src/components/Inventory/ProductFormFields.tsx', 'utf8');
    const i = src.indexOf('{t("inventory.tax_status_label")}');
    expect(src.slice(i - 260, i)).toContain('data-vat-only');
  });
});
