// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { afterEach, describe, expect, it } from 'vitest';
import SettingsTaxTab from './SettingsTaxTab';

// The VAT rate is on the form's control (a NumberField, seen-order-speed-number-fields-task.md phase 3).
function WithControl({ children }: { children: (control: never) => React.ReactElement }) {
  return children(useForm({ defaultValues: { taxSettings: { vatRate: 15 } } }).control as never);
}
afterEach(cleanup);

// seen-simplified-invoice-no-trn-task.md, phase 2: VAT with or without a number.
describe('the tax settings tab', () => {
  const t = ((k: string, d?: unknown) => (typeof d === 'string' ? d : k)) as any;
  const open = () => render(<WithControl>{(control) => <SettingsTaxTab control={control} handleSubmit={((fn: any) => fn) as any} onSave={async () => {}} isRtl t={t} taxEnabled
    register={((name: string) => ({ name, onChange: () => {}, onBlur: () => {}, ref: () => {} })) as any} setValue={(() => {}) as any}
    errors={{}} tailoringTaxType="inclusive" saveSuccess={false} canEdit isSubmitting={false} />}</WithControl>);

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

  // seen-order-speed-number-fields-task.md, phase 3 (batch 4): the VAT rate is a NumberField on the form.
  it('the VAT rate is a text field showing 15; ١٠ typed is 10 in the form', () => {
    let read: () => unknown = () => undefined;
    function WithForm() {
      const form = useForm({ defaultValues: { taxSettings: { vatRate: 15 } } as any });
      read = () => form.getValues('taxSettings.vatRate' as any);
      return <SettingsTaxTab handleSubmit={((fn: any) => fn) as any} onSave={async () => {}} isRtl t={t} taxEnabled
        register={form.register} control={form.control} setValue={form.setValue}
        errors={{}} tailoringTaxType="inclusive" saveSuccess={false} canEdit isSubmitting={false} />;
    }
    render(<WithForm />);
    const rate = document.getElementById('settings-tax-vat-rate') as HTMLInputElement;
    expect(rate.type).toBe('text');
    expect(rate.value).toBe('15');
    fireEvent.focus(rate);
    fireEvent.change(rate, { target: { value: '١٠' } });
    expect(rate.value).toBe('10');
    expect(read()).toBe(10);
  });
});
