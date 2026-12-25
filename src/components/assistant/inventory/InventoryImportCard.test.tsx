// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../../../i18n/locales/ar.json';

// seen-salem-actions-inventory-task.md, phase 3: the import card. The rows are the attached file's, read
// in this page; «أضف N صنف» saves the valid ones with the import screen's own writeProductImportRows.
const writeProductImportRows = vi.fn();
vi.mock('../../../utils/productImport', async (orig) => ({
  ...(await orig<typeof import('../../../utils/productImport')>()),
  writeProductImportRows: (...a: unknown[]) => writeProductImportRows(...a),
}));
vi.mock('../../../lib/supabase/client', () => ({ supabase: { from: vi.fn() } }));
vi.mock('./useInventoryActionContext', () => ({
  useInventoryActionContext: () => ({
    tenantId: 't1', currentStaff: null, categories: [],
    categoryOptions: [{ value: 'ready_made', label: 'جاهز' }],
    loadBranches: async () => [{ id: 'b1' }],
    loadTaken: async () => ({ skus: new Set(['111']), barcodes: new Set() }),
  }),
}));
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ handleError: vi.fn(), error: vi.fn(), success: vi.fn() }) }));
const reportCardOutcome = vi.fn();
vi.mock('./reportOutcome', () => ({ reportCardOutcome: (...a: unknown[]) => reportCardOutcome(...a) }));

import { InventoryImportCard } from './InventoryImportCard';
import { rememberImportFile } from './importFile';

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
beforeEach(() => { writeProductImportRows.mockReset(); reportCardOutcome.mockReset(); });
afterEach(cleanup);

const raw: any[][] = [['الاسم', 'سعر البيع', 'التصنيف', 'SKU']];
for (let i = 1; i <= 30; i++) raw.push([`منتج ${i}`, i === 28 || i === 29 ? '' : 10 + i, 'جاهز', i === 30 ? '111' : '']);
rememberImportFile('f-30', 'منتجات.xlsx', { headerRow: raw[0].map(String), raw });

const result = { ready: true, fileId: 'f-30', columnOverrides: {}, defaults: {}, skipInvalid: true };
const show = (props: Partial<React.ComponentProps<typeof InventoryImportCard>> = {}) => {
  const onOutcome = vi.fn();
  render(<MemoryRouter><InventoryImportCard result={result} onOutcome={onOutcome} {...props} /></MemoryRouter>);
  return onOutcome;
};

describe('InventoryImportCard', () => {
  it('the counts, the first 20 rows, and «أضف 27 صنف»; nothing saved yet', async () => {
    show();
    expect(await screen.findByRole('button', { name: 'أضف 27 صنف' })).toBeTruthy();
    expect(screen.getByText('منتج 1')).toBeTruthy();
    expect(screen.getByText('منتج 20')).toBeTruthy(); // the 20th valid row
    expect(screen.queryByText('منتج 21')).toBeNull();
    expect(screen.getByText(/و7 سطر غيرها/)).toBeTruthy();
    expect(writeProductImportRows).not.toHaveBeenCalled();
  });

  it('«أضف» saves the valid rows once, then the count and the rows that failed', async () => {
    writeProductImportRows.mockResolvedValue({ succeeded: 26, failures: [{ rowNumber: 5, name: 'منتج 4', skuText: '', reason: 'رفضته القاعدة' }], branchInventoryError: null });
    const onOutcome = show();
    const add = await screen.findByRole('button', { name: 'أضف 27 صنف' });
    await act(async () => { fireEvent.click(add); });
    await waitFor(() => expect(onOutcome).toHaveBeenCalled());
    expect(writeProductImportRows).toHaveBeenCalledTimes(1);
    const [, rows, branches, tenantId] = writeProductImportRows.mock.calls[0];
    expect(rows).toHaveLength(27);
    expect(branches).toEqual([{ id: 'b1' }]);
    expect(tenantId).toBe('t1');
    expect(onOutcome.mock.calls[0][0]).toMatchObject({ status: 'saved', count: 26, failures: [{ rowNumber: 5, name: 'منتج 4', reason: 'رفضته القاعدة' }] });
    expect(reportCardOutcome).toHaveBeenCalledWith({ tool: 'draftInventoryImport', status: 'saved', count: 26, failed: 1 });
  });

  it('once added: the count, the failures, no button', () => {
    show({ outcome: { status: 'saved', note: '', count: 26, failures: [{ rowNumber: 5, name: 'منتج 4', reason: 'رفضته القاعدة' }] } });
    expect(screen.getByText('انضاف 26 صنف ✓')).toBeTruthy();
    expect(screen.getByText(/منتج 4/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /أضف/ })).toBeNull();
  });

  it('the file is gone (the page was closed): «ارفق الملف مرة ثانية»', () => {
    show({ result: { ...result, fileId: 'gone' } });
    expect(screen.getByText(ar.ai.inventory.reattach)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /أضف/ })).toBeNull();
  });
});
