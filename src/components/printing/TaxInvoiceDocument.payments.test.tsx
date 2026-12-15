// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// seen-full-live-test-2026-12-13-task.md, م1: the printed invoice (80mm, A4 and the PDF made from it) says every way it was paid.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => ({ 'common.payment_methods.cash': 'نقدي', 'common.payment_methods.network': 'شبكة', 'common.payment_methods.network_printed': 'شبكة خارجية', 'pos.cash': 'نقدي' } as Record<string, string>)[k] ?? k, i18n: { language: 'ar' } }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ orderItemFields: [] }) }));
vi.mock('../../services/employeeAuditService', () => ({ logEmployeeAction: vi.fn() }));
vi.mock('../../services/zatcaService', () => ({ generateZatcaQR: () => 'qr' }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock('../../utils/pdfGenerator', () => ({ downloadInvoicePDF: vi.fn(), shareOrDownloadInvoicePDF: vi.fn() }));
vi.mock('../../utils/whatsapp', () => ({ openWhatsApp: vi.fn(), whatsappMessage: () => 'msg' }));
vi.mock('../../utils/printManager', () => ({ printElementDetailed: vi.fn(), getConfiguredPaperSize: (d: string) => d }));
const paymentsFor = vi.fn();
vi.mock('./useOrderPayments', () => ({ useOrderPayments: (...a: unknown[]) => paymentsFor(...a) }));
const { Pay } = vi.hoisted(() => ({ Pay: ({ paymentMethod, paymentMethodEn }: { paymentMethod: string; paymentMethodEn?: string }) => React.createElement('div', { 'data-testid': 'pay' }, `${paymentMethod} / ${paymentMethodEn}`) }));
vi.mock('./TaxInvoice', () => ({ default: Pay }));
vi.mock('./SimplifiedTaxInvoice', () => ({ default: Pay }));
vi.mock('./UntaxedInvoice', () => ({ default: Pay }));

import { TaxInvoiceDocument } from './TaxInvoiceModal';

afterEach(() => { cleanup(); paymentsFor.mockReset(); });

const ORDER = { id: 'inv-1', orderId: 'ord-167', tenantId: 't1', invoiceNumber: 'INV-162', totalAmount: 150, taxAmount: 19.57, paidAmount: 150, paymentMethod: 'cash', items: [], issuedAt: '2026-12-13T00:00:00Z' } as any;
const TENANT = { id: 't1', name: 'محل' } as any;

describe('the invoice\'s payment line, from the order\'s payments', () => {
  // seen-split-payment-task.md (the founder, 15 December): the ways' names only, «شبكة» printed «شبكة خارجية».
  it('50 cash then 100 by card: «نقدي + شبكة خارجية / Cash + Card», no amounts', () => {
    paymentsFor.mockReturnValue([{ method: 'cash', amount: 50 }, { method: 'network', amount: 100 }]);
    render(<TaxInvoiceDocument order={ORDER} tenant={TENANT} onClose={() => {}} controls="none" />);
    for (const el of screen.getAllByTestId('pay')) expect(el.textContent).toBe('نقدي + شبكة خارجية / Cash + Card');
    expect(paymentsFor).toHaveBeenCalledWith(ORDER);
  });
  it('the payments not read (yet): the order\'s own way', () => {
    paymentsFor.mockReturnValue(undefined);
    render(<TaxInvoiceDocument order={ORDER} tenant={TENANT} onClose={() => {}} controls="none" />);
    for (const el of screen.getAllByTestId('pay')) expect(el.textContent).toBe('نقدي / Cash');
  });
});
