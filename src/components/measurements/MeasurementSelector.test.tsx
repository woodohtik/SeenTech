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
        rememberAdvanced={false}
      />
    </QueryClientProvider>
  );
}

const valueField = (name: string) => screen.getAllByRole('textbox', { name }).find((el) => el.getAttribute('inputmode') === 'decimal') as HTMLInputElement;

describe('MeasurementSelector views', () => {
  it('opens on «بيانات ورسم» (today\'s screen) and offers the three', () => {
    render(<Harness />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['measurements.view_data', 'measurements.view_figure', 'measurements.view_data_drawing']);
    expect(screen.getByRole('tab', { name: 'measurements.view_data_drawing' }).getAttribute('aria-selected')).toBe('true');
  });

  it('a value typed in one view is there in the others', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('tab', { name: 'measurements.view_data' }));
    fireEvent.change(valueField('measurements.part_label.chest'), { target: { value: '110' } });
    fireEvent.click(screen.getByRole('tab', { name: 'measurements.view_data_drawing' }));
    expect(valueField('measurements.part_label.chest').value).toBe('110');
  });

  it('the device remembers its view', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('tab', { name: 'measurements.view_data' }));
    cleanup();
    render(<Harness />);
    expect(screen.getByRole('tab', { name: 'measurements.view_data' }).getAttribute('aria-selected')).toBe('true');
  });

  it('one view only (the customer\'s link): no tabs', () => {
    render(<Harness views={['data']} />);
    expect(screen.queryByRole('tab')).toBeNull();
    expect(document.querySelector('[data-measurement-view="data"]')).toBeTruthy();
  });

  it('read only: today\'s screen, no tabs', () => {
    render(<Harness readOnly />);
    expect(screen.queryByRole('tab')).toBeNull();
  });
});
