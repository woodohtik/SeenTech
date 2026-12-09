// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { CompactMeasurements } from '../compact/CompactMeasurements';
import { MeasureGuardProvider } from './MeasureGuard';
import { useMeasureGuard } from './useMeasureGuard';
import { resolveMeasurementTemplate, type TemplateView } from '../../../constants/measurementTemplate';
import type { Measurements } from '../../../types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
const NINE = resolveMeasurementTemplate([], 'thobe');
vi.mock('../../../hooks/useMeasurementTemplate', () => ({ useMeasurementTemplate: (_s: string, given: unknown) => ({ template: given, settings: {} }) }));

// seen-measure-guard-task.md, phase 4: the warning on a piece's measurements, in an inch shop (the mockup's numbers).
afterEach(cleanup);
const IN = 2.54;
const SAVED = { length: 57 * IN, shoulder: 18 * IN, sleeve: 24.5 * IN, chest: 44 * IN, neck: 15 * IN } as Measurements;

function Harness({ view = 'data', onSave }: { view?: TemplateView; onSave: (v: Measurements) => void }) {
  const [values, setValues] = useState<Measurements>(SAVED);
  const guard = useMeasureGuard({ set: 'thobe', template: NINE, values, saved: SAVED, unit: 'inch', onChange: setValues as (v: never) => void, onConfirm: () => onSave(values) });
  return (
    <MeasureGuardProvider guard={guard}>
      <CompactMeasurements dress={false} template={NINE} view={view} values={values} measurementUnit="inch" onChange={setValues} box={{ w: 752, h: 448 }} />
      <button type="button" data-save="" onClick={() => { if (!guard.ask()) onSave(values); }}>save</button>
    </MeasureGuardProvider>
  );
}
const input = (key: string) => document.getElementById(`mfit-${key}`) as HTMLInputElement;
const mark = (key: string) => document.querySelector<HTMLButtonElement>(`[data-guard-mark="${key}"]`);
const typeIn = (key: string, text: string, leave = true) => {
  fireEvent.focus(input(key));
  fireEvent.change(input(key), { target: { value: text } });
  if (leave) fireEvent.blur(input(key));
};
const status = () => document.querySelector('[data-guard-status]')!.getAttribute('data-guard-status');

describe('a field with an unusual number', () => {
  it('says so once it is left, not while it is typed in: amber, ⚠ inside it, its reasons for a screen reader', () => {
    render(<Harness onSave={vi.fn()} />);
    typeIn('length', '61', false);
    expect(mark('length')).toBeNull();
    fireEvent.blur(input('length'));
    expect(mark('length')).not.toBeNull();
    expect(input('length').getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(input('length').getAttribute('aria-describedby')!)!.textContent).toContain('measurements.guard.change');
    expect(input('length').className).toContain('bg-[var(--seen-warning-bg)]');
    expect(status()).toBe('1');
  });
  it('its suggestion fixes the number, and the warning goes', () => {
    render(<Harness onSave={vi.fn()} />);
    typeIn('neck', '38');
    fireEvent.click(mark('neck')!);
    const fix = document.querySelector<HTMLButtonElement>('[data-guard-popover="neck"] [data-guard-fix="neck"]')!;
    expect(fix.textContent).toContain('measurements.guard.fix_unit');
    fireEvent.click(fix);
    expect(input('neck').value).toBe('15');
    expect(mark('neck')).toBeNull();
    expect(status()).toBe('0');
  });
  it('the number typed over the cap is the one checked: 445 offers 44½', () => {
    render(<Harness onSave={vi.fn()} />);
    typeIn('chest', '445');
    fireEvent.focus(input('chest'));
    const pop = document.querySelector('[data-guard-popover="chest"]')!;
    expect(pop.textContent).toContain('measurements.guard.decimal');
    fireEvent.click(pop.querySelector<HTMLButtonElement>('[data-guard-fix="chest"]')!);
    expect(input('chest').value).toBe('44 ½');
  });
  it('«الرقم صحيح» hides the warning until the number changes', () => {
    render(<Harness onSave={vi.fn()} />);
    typeIn('length', '61');
    fireEvent.click(mark('length')!);
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-guard-keep="length"]')!);
    expect(mark('length')).toBeNull();
    typeIn('length', '62');
    expect(mark('length')).not.toBeNull();
  });
  it('the same marks on the box over the drawing («رسومي»)', () => {
    render(<Harness view="figure" onSave={vi.fn()} />);
    typeIn('length', '61');
    expect(document.querySelector('[data-guard-chip="length"]')).not.toBeNull();
    expect(input('length').getAttribute('aria-invalid')).toBe('true');
  });
});

describe('the save', () => {
  it('asks in one window with every unusual measurement; «المقاسات صحيحة، احفظ» saves them as they are', async () => {
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);
    typeIn('length', '61');
    typeIn('neck', '38');
    fireEvent.click(document.querySelector('[data-save]')!);
    expect(onSave).not.toHaveBeenCalled();
    expect([...document.querySelectorAll('[data-guard-row]')].map((r) => r.getAttribute('data-guard-row'))).toEqual(['length', 'neck']);
    fireEvent.click(document.querySelector('[data-guard-save]')!);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].length).toBeCloseTo(61 * IN);
    expect(onSave.mock.calls[0][0].neck).toBeCloseTo(38 * IN);
  });
  it('all fixed from the window: saved straight away, with the fixes', async () => {
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);
    typeIn('neck', '38');
    fireEvent.click(document.querySelector('[data-save]')!);
    await act(async () => { fireEvent.click(document.querySelector('[data-guard-row="neck"] [data-guard-fix="neck"]')!); });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].neck).toBeCloseTo(15 * IN);
    expect(document.querySelector('[data-guard-row]')).toBeNull();
  });
  it('«رجوع للتعديل» closes the window and goes to the first unusual field', async () => {
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);
    typeIn('neck', '38');
    typeIn('length', '61');
    fireEvent.click(document.querySelector('[data-save]')!);
    await act(async () => {
      fireEvent.click(document.querySelector('[data-guard-back]')!);
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(document.querySelector('[data-guard-row]')).toBeNull();
    expect(document.activeElement).toBe(input('length'));
    expect(onSave).not.toHaveBeenCalled();
  });
  it('nothing unusual: saved with no window', () => {
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);
    typeIn('length', '58');
    fireEvent.click(document.querySelector('[data-save]')!);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-guard-row]')).toBeNull();
  });
});
