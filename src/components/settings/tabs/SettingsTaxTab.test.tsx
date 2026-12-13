// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import SettingsTaxTab from './SettingsTaxTab';

afterEach(cleanup);

// seen-simplified-invoice-no-trn-task.md, phase 2: VAT with or without a number.
describe('the tax settings tab', () => {
  const t = ((k: string, d?: unknown) => (typeof d === 'string' ? d : k)) as any;
  const open = () => render(<SettingsTaxTab handleSubmit={((fn: any) => fn) as any} onSave={async () => {}} isRtl t={t} taxEnabled
    register={((name: string) => ({ name, onChange: () => {}, onBlur: () => {}, ref: () => {} })) as any} setValue={(() => {}) as any}
    errors={{}} tailoringTaxType="inclusive" saveSuccess={false} canEdit isSubmitting={false} />);

  it('the switch is «ضريبة القيمة المضافة», calculated on every sale', () => {
    const { container } = open();
    expect(container.textContent).toContain('ضريبة القيمة المضافة');
    expect(container.textContent).toContain('تنحسب على كل بيع وتطلع في الفاتورة');
  });

  it('the VAT number and the legal name are optional, the number with its hint', () => {
    const { container } = open();
    const trn = container.querySelector('input[name="taxSettings.trn"]') as HTMLInputElement;
    const legal = container.querySelector('input[name="taxSettings.legalName"]') as HTMLInputElement;
    expect(trn).toBeTruthy();
    expect(trn.required).toBe(false);
    expect(legal.required).toBe(false);
    expect(screen.getByText('اختياري. بدونه تطلع الفاتورة والرقم الضريبي فاضي')).toBeTruthy();
  });
});
