// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

const AR: Record<string, string> = { 'orders.custom_thobe': 'تفصيل ثوب', 'orders.ready_made': 'جاهز' };
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => AR[k] ?? k, i18n: { language: 'ar' } }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ orderItemFields: [] }) }));
vi.mock('../../services/employeeAuditService', () => ({ logEmployeeAction: vi.fn() }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock('../../utils/pdfGenerator', () => ({ downloadInvoicePDF: vi.fn(), shareOrDownloadInvoicePDF: vi.fn() }));
vi.mock('../../utils/whatsapp', () => ({ openWhatsApp: vi.fn(), whatsappMessage: () => 'msg' }));
vi.mock('../../utils/printManager', () => ({ printElementDetailed: vi.fn(), getConfiguredPaperSize: (d: string) => d }));
vi.mock('../../lib/tenantRow', () => ({ readTenantRow: vi.fn(), forgetTenantRow: vi.fn() }));

import { TaxInvoiceDocument } from './TaxInvoiceModal';

// seen-b2b-tax-invoice-official-task.md, phase 4 item 1: the tax invoice for a business, as printed.
afterEach(cleanup);

const SELLER_ADDRESS = { building_number: '2468', street: 'طريق الإمام سعود', district: 'الرمال', city: 'الرياض', postal_code: '13256', additional_number: '7788', country: 'SA' };
const BUYER_ADDRESS = { building_number: '3311', street: 'شارع العليا', district: 'الورود', city: 'الرياض', postal_code: '12252', additional_number: '6655', country: 'SA' };

const TENANT = {
  id: 't1', name: 'noman Store', vatNumber: '300000000000003', commercialRegister: '7750581818', phone: '+966567327309',
  national_address: SELLER_ADDRESS, iban: 'SA0380000000608010167519', bank_name: 'مصرف الراجحي',
} as any;

const ORDER = {
  id: 'inv-1', tenantId: 't1', invoiceNumber: 'INV-144', isB2B: true, issuedAt: '2026-12-11T02:12:00Z',
  customerName: 'سلطان', b2bCompanyName: 'مؤسسة سلطان السهلي', b2bTRN: '302643542762553', b2bCr: '1010101010', b2bAddress: BUYER_ADDRESS,
  items: [{ type: 'custom', garmentType: '', fabric: 'ياباني', price: 100, quantity: 1, taxType: 'inclusive' }],
  totalAmount: 100, taxAmount: 13.04, paidAmount: 100,
} as any;

const invoice = (order = ORDER, tenant = TENANT) => {
  render(<TaxInvoiceDocument order={order} tenant={tenant} onClose={() => {}} controls="none" />);
  return document.querySelector<HTMLElement>('#standard-tax-invoice-container')!;
};
const pagesText = (root: HTMLElement) => Array.from(root.querySelectorAll('[data-a4-page]')).map((p) => p.textContent).join('\n');

describe('the tax invoice for a business', () => {
  it('no made-up or removed text: no brand, guest, status, thanks, barcode or «صنف مخصص»', () => {
    const root = invoice();
    const text = pagesText(root);
    for (const gone of ['Seen System Brand', 'Guest Client', 'Guest Customer', 'حالة الفاتورة', 'شكراً لزيارتكم', 'Thank you', 'صنف مخصص', 'المملكة العربية السعودية', 'Saudi Arabia']) {
      expect(text, gone).not.toContain(gone);
    }
    expect(root.querySelector('[data-testid="invoice-barcode"]')).toBeNull();
  });

  it('the seller and the buyer, each with name, VAT number, CR and national address', () => {
    const root = invoice();
    const seller = root.querySelector('[data-a4-page] [data-party="seller"]')!.textContent!;
    expect(seller).toContain('noman Store');
    expect(seller).toContain('300000000000003');
    expect(seller).toContain('7750581818');
    expect(seller).toContain('مبنى 2468، طريق الإمام سعود، حي الرمال، الرياض 13256، رقم إضافي 7788، السعودية');
    const buyer = root.querySelector('[data-a4-page] [data-party="buyer"]')!.textContent!;
    expect(buyer).toContain('مؤسسة سلطان السهلي');
    expect(buyer).toContain('302643542762553');
    expect(buyer).toContain('1010101010');
    expect(buyer).toContain('مبنى 3311، شارع العليا، حي الورود، الرياض 12252، رقم إضافي 6655، السعودية');
  });

  it('the table: the discount column, and the line «تفصيل ثوب، قماش ياباني»', () => {
    const root = invoice();
    const heads = Array.from(root.querySelectorAll('[data-a4-page] thead th')).map((th) => th.textContent);
    expect(heads.some((h) => h!.startsWith('الخصم'))).toBe(true);
    expect(heads).toHaveLength(9);
    expect(pagesText(root)).toContain('تفصيل ثوب، قماش ياباني');
  });

  it('the amount in words, the bank line (Q4) and «صفحة 1 من 1»', () => {
    const root = invoice();
    expect(root.querySelector('[data-a4-page] [data-amount-words]')!.textContent).toContain('مائة ريال سعودي فقط لا غير');
    expect(root.querySelector('[data-a4-page] [data-bank]')!.textContent).toContain('SA03 8000 0000 6080 1016 7519');
    expect(root.querySelector('[data-a4-page] [data-page-number]')!.textContent).toBe('صفحة 1 من 1');
  });

  it('no bank line without a valid IBAN; no logo box without a logo', () => {
    const root = invoice(ORDER, { ...TENANT, iban: 'SA12' });
    expect(root.querySelector('[data-bank]')).toBeNull();
    expect(root.querySelector('[data-a4-page] img')).toBeNull();
  });

  it('one layout for every screen: no window-width variants inside the invoice', () => {
    const root = invoice();
    const classes = Array.from(root.querySelectorAll('[data-a4-page], [data-a4-page] *')).map((el) => el.getAttribute('class') || '');
    expect(classes.filter((c) => /(^|\s)(sm|md|lg|xl):/.test(c))).toEqual([]);
  });
});
