// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useForm } from 'react-hook-form';
import SettingsTaxTab from './SettingsTaxTab';

// seen-full-live-test-2026-12-13-task.md, ت20: VAT was on (the card shaded, the tick) and the switch looked off. It is
// now drawn as every other switch of the system (ToggleCard, StyleGroupVisibility): on = the brand colour with the
// knob at the end; off = grey with the knob at the start -- and the word «مفعّلة» / «موقوفة» beside it.
// The VAT rate is on the form's control (a NumberField, seen-order-speed-number-fields-task.md phase 3).
function WithControl({ children }: { children: (control: never) => React.ReactElement }) {
  return children(useForm({ defaultValues: { taxSettings: { vatRate: 15 } } }).control as never);
}
afterEach(cleanup);
const t = ((k: string, d?: unknown) => (typeof d === 'string' ? d : k)) as never;
const open = (on: boolean) => render(<WithControl>{(control) => <SettingsTaxTab control={control} handleSubmit={((fn: unknown) => fn) as never} onSave={async () => {}} isRtl t={t} taxEnabled={on}
  register={((name: string) => ({ name, onChange: () => {}, onBlur: () => {}, ref: () => {} })) as never} setValue={(() => {}) as never}
  errors={{}} tailoringTaxType="inclusive" saveSuccess={false} canEdit isSubmitting={false} />}</WithControl>);

describe('the VAT switch', () => {
  it('on: the brand colour, the knob at the end, «مفعّلة»', () => {
    const { container } = open(true);
    const sw = container.querySelector('[data-vat-switch]')!;
    expect(sw.className).toMatch(/\bbg-brand\b/);
    expect(sw.className).toMatch(/\bjustify-end\b/);
    expect(container.querySelector('[data-vat-state]')!.textContent).toBe('مفعّلة');
  });
  it('off: grey, the knob at the start, «موقوفة»', () => {
    const { container } = open(false);
    const sw = container.querySelector('[data-vat-switch]')!;
    expect(sw.className).toMatch(/\bbg-border\b/);
    expect(sw.className).toMatch(/\bjustify-start\b/);
    expect(container.querySelector('[data-vat-state]')!.textContent).toBe('موقوفة');
  });
});
