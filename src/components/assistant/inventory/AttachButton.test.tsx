// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../../../i18n/locales/ar.json';

// seen-salem-actions-inventory-task.md, phase 4: the file is read here, in the page. Salem gets the
// summary and the first 5 rows; the rows stay in this page; over 5MB or another type is refused.
vi.mock('./useInventoryActionContext', () => ({
  useInventoryActionContext: () => ({
    tenantId: 't1', currentStaff: null, categories: [],
    categoryOptions: [{ value: 'ready_made', label: 'جاهز' }],
    loadBranches: async () => [],
    loadTaken: async () => ({ skus: new Set<string>(), barcodes: new Set<string>() }),
  }),
}));
const toastError = vi.fn();
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ handleError: vi.fn(), error: toastError, success: vi.fn() }) }));

import { AttachButton } from './AttachButton';
import { importFileFor } from './importFile';

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
beforeEach(() => toastError.mockReset());
afterEach(cleanup);

const pick = async (file: File) => {
  const input = document.querySelector('[data-attach-input]') as HTMLInputElement;
  await act(async () => { fireEvent.change(input, { target: { files: [file] } }); });
};

describe('AttachButton', () => {
  it('only xlsx, xls and csv are offered', () => {
    render(<AttachButton onSend={vi.fn()} />);
    expect(screen.getByRole('button', { name: ar.ai.inventory.attach })).toBeTruthy();
    expect((document.querySelector('[data-attach-input]') as HTMLInputElement).accept).toBe('.xlsx,.xls,.csv');
  });

  it('over 5MB: refused, nothing sent', async () => {
    const onSend = vi.fn();
    render(<AttachButton onSend={onSend} />);
    const big = new File(['x'], 'كبير.xlsx');
    Object.defineProperty(big, 'size', { value: 5 * 1024 * 1024 + 1 });
    await pick(big);
    expect(toastError).toHaveBeenCalledWith(ar.ai.inventory.attach_too_big);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('another type: refused', async () => {
    const onSend = vi.fn();
    render(<AttachButton onSend={onSend} />);
    await pick(new File(['x'], 'صورة.pdf'));
    expect(toastError).toHaveBeenCalledWith(ar.ai.inventory.attach_bad_type);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('a 30-row file: Salem gets the summary with 5 rows; the bubble shows the name and size; the rows stay here', async () => {
    const lines = ['الاسم,سعر البيع,التصنيف,الموسم'];
    for (let i = 1; i <= 30; i++) lines.push(`منتج ${i},${10 + i},جاهز,أبيض`);
    const file = new File([lines.join('\n')], 'منتجات.csv', { type: 'text/csv' });
    const onSend = vi.fn(() => true);
    render(<AttachButton onSend={onSend} />);
    await pick(file);
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));
    const [summary, extra] = onSend.mock.calls[0] as unknown as [string, { attachment: { name: string; size: number } }];
    expect(extra.attachment).toEqual({ name: 'منتجات.csv', size: file.size });
    expect(summary).toContain('منتجات.csv');
    expect(summary).toContain('منتج 5');
    expect(summary).not.toContain('منتج 6');
    expect(summary).toContain('«الموسم» ← ما له حقل');
    const id = /رقم الملف: ([^\]]+)\]/.exec(summary)![1];
    expect(importFileFor(id)!.sheet.raw).toHaveLength(31);
  });
});
