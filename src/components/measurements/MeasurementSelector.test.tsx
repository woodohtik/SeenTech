// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MeasurementSelector } from './MeasurementSelector';
import { resolveMeasurementTemplate, type TemplateView } from '../../constants/measurementTemplate';
import type { Measurements } from '../../types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name !== undefined ? `${k}:${o.name}` : o?.count !== undefined ? `${k}:${o.count}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

vi.mock('../Branding', () => ({ default: () => null }));

// seen-measurement-templates-task.md, phase 3: three views over the same
// values; switching loses nothing.
beforeEach(() => { try { localStorage.clear(); } catch { /* none */ } });
afterEach(cleanup);

function Harness({ views, readOnly, onValues }: { views?: TemplateView[]; readOnly?: boolean; onValues?: (v: Measurements) => void }) {
  const [values, setValues] = useState<Measurements>({});
  return (
    <QueryClientProvider client={new QueryClient()}>
      <MeasurementSelector
        set="thobe"
        values={values}
        onChange={(v) => { setValues(v); onValues?.(v); }}
        measurementUnit="cm"
        template={resolveMeasurementTemplate([], 'thobe')}
        views={views}
        readOnly={readOnly}
      />
    </QueryClientProvider>
  );
}

const valueField = (name: string) => screen.getAllByRole('textbox', { name }).find((el) => el.getAttribute('inputmode') === 'decimal') as HTMLInputElement;

describe('MeasurementSelector views', () => {
  // seen-order-inline-customer-task.md, item 4: «رسومي» is the default (it was «بيانات ورسم»).
  it('opens on «رسومي» and offers the three', () => {
    render(<Harness />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['measurements.view_data', 'measurements.view_figure(measurements.default_view_mark)', 'measurements.view_data_drawing']);
    expect(screen.getByRole('tab', { name: /^measurements.view_figure/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('a value typed in one view is there in the others', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('tab', { name: 'measurements.view_data' }));
    fireEvent.change(valueField('measurements.part_label.chest'), { target: { value: '110' } });
    fireEvent.click(screen.getByRole('tab', { name: /^measurements.view_data_drawing/ }));
    expect(valueField('measurements.part_label.chest').value).toBe('110');
  });

  // seen-measurements-default-view-fields-style-on-order-task.md, question 1:
  // a switch lasts until the window closes; the shop's default opens next time,
  // even on a device that kept an old choice.
  it("opens on the shop's default every time, whatever this device chose before", async () => {
    localStorage.setItem('seen.measurements.view', 'data');
    vi.resetModules();
    const { MeasurementSelector: Fresh } = await import('./MeasurementSelector');
    expect(localStorage.getItem('seen.measurements.view'), 'the old key is cleared').toBeNull();
    const view = () => render(
      <QueryClientProvider client={new QueryClient()}>
        <Fresh set="thobe" values={{}} onChange={() => {}} measurementUnit="cm" template={resolveMeasurementTemplate([], 'thobe')} />
      </QueryClientProvider>);
    view();
    fireEvent.click(screen.getByRole('tab', { name: /measurements.view_data$/ }));
    cleanup();
    view();
    expect(screen.getByRole('tab', { name: /measurements.view_figure/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('the default tab says so in words', () => {
    render(<Harness />);
    expect(screen.getByRole('tab', { name: /measurements.view_figure/ }).textContent).toContain('measurements.default_view_mark');
  });

  it('one view only (the customer\'s link): no tabs', () => {
    render(<Harness views={['data']} />);
    expect(screen.queryByRole('tab')).toBeNull();
    expect(document.querySelector('[data-measurement-view="data"]')).toBeTruthy();
  });

  it('read only: «بيانات ورسم» still (the default is «رسومي»), no tabs', () => {
    render(<Harness readOnly />);
    expect(screen.queryByRole('tab')).toBeNull();
    // «بيانات» and «رسومي» mark themselves; «بيانات ورسم» is the one without a mark.
    expect(document.querySelector('[data-measurement-view]')).toBeNull();
  });
});

// seen-measurements-default-view-fields-style-on-order-task.md, phase 3 item 5:
// a measurement turned off with a value for this customer is shown, read only.
describe('old measurements', () => {
  it('the waist this customer has, now off by default, is listed under «مقاسات قديمة» in every view', () => {
    for (const view of ['data', 'figure', 'data_drawing'] as TemplateView[]) {
      render(
        <QueryClientProvider client={new QueryClient()}>
          <MeasurementSelector set="thobe" values={{ waist: 80, length: 150 } as Measurements} onChange={() => {}} measurementUnit="cm"
            template={resolveMeasurementTemplate([], 'thobe')} views={[view]} />
        </QueryClientProvider>);
      const old = screen.getByRole('region', { name: 'measurements.retired_title' });
      expect(old.querySelector('[data-retired="waist"]')!.textContent).toContain('80');
      expect(old.querySelector('[data-retired="length"]'), 'a shown one is not «old»').toBeNull();
      cleanup();
    }
  });

  it('nothing turned off with a value: no list', () => {
    render(<Harness />);
    expect(screen.queryByRole('region', { name: 'measurements.retired_title' })).toBeNull();
  });
});
