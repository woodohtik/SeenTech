// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const print = vi.fn(async () => ({ ok: true }));
vi.mock('../../utils/printManager', () => ({ printElementDetailed: print, getConfiguredPaperSize: () => '80mm' }));
vi.mock('../../utils/pdfGenerator', () => ({ downloadInvoicePDF: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { PosIssuedActions } from './PosIssuedActions';

afterEach(cleanup);

// seen-simplified-invoice-no-trn-task.md, phase 4: «تم إصدار الفاتورة» gets a fourth button.
describe('the issued sale\'s buttons', () => {
  it('«طباعة إيصال» after «طباعة», printing the receipt area on the thermal paper', async () => {
    const t = ((k: string) => k) as any;
    render(<PosIssuedActions t={t} invoiceData={{} as any} invoiceNumber="INV-9" toastError={() => {}} handleShareWhatsApp={() => {}} />);
    const names = screen.getAllByRole('button').map((b) => b.textContent?.trim());
    expect(names).toEqual(['pos.receipt_print', 'tax_invoices.print_receipt', 'pos.download_pdf', 'pos.share_whatsapp']);
    await act(async () => { screen.getByRole('button', { name: 'tax_invoices.print_receipt' }).click(); });
    expect(print).toHaveBeenCalledWith('pos-receipt-print-area', expect.objectContaining({ paperSize: '80mm' }));
  });
});
