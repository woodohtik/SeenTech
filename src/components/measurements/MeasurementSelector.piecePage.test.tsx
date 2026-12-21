// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MeasurementSelector } from './MeasurementSelector';
import { resolveMeasurementTemplate, type TemplateRow, type TemplateView } from '../../constants/measurementTemplate';
import type { Measurements } from '../../types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name !== undefined ? `${k}:${o.name}` : o?.count !== undefined ? `${k}:${o.count}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
vi.mock('../Branding', () => ({ default: () => null }));

// seen-piece-measure-views-restore-task.md: what a piece's page asks of the customer page's selector, each by a
// property that is left out everywhere else -- left out, the selector is what it was.
afterEach(cleanup);

const row = (over: Partial<TemplateRow> & Pick<TemplateRow, 'field_key' | 'kind'>): TemplateRow => ({
  label_ar: null, label_en: null, label_ur: null, sort: 0, tier: 'basic', column_side: 'end',
  required: false, hidden: false, customer_visible: false, archived: false, zone: null, max_cm: 200, ...over,
});
// The customer has a value in a measurement the shop turned off since.
const withRetired = resolveMeasurementTemplate([row({ field_key: 'chest', kind: 'builtin', hidden: true, sort: 4 })], 'thobe');

function Harness({ set = 'thobe', start = {}, template, ...over }: Partial<React.ComponentProps<typeof MeasurementSelector>> & { start?: Measurements }) {
  const [values, setValues] = useState<Measurements>(start);
  return (
    <QueryClientProvider client={new QueryClient()}>
      <MeasurementSelector set={set} values={values} onChange={setValues} measurementUnit="cm"
        template={template ?? resolveMeasurementTemplate([], set === 'womens' ? 'womens' : 'thobe')} {...over} />
    </QueryClientProvider>
  );
}
const tab = (view: string) => screen.getByRole('tab', { name: new RegExp(`^measurements\\.${view}(\\s|\\(|$)`) });
const marked = () => [...document.querySelectorAll('input[aria-invalid="true"]')].map((el) => el.id);

describe('onView: the page is told which view is shown', () => {
  it('at first (the default), and on every switch', () => {
    const seen: TemplateView[] = [];
    render(<Harness onView={(v) => seen.push(v)} />);
    expect(seen).toEqual(['figure']);
    fireEvent.click(tab('view_data'));
    fireEvent.click(tab('view_data_drawing'));
    expect(seen).toEqual(['figure', 'data', 'data_drawing']);
  });

  it('left out: nothing is asked of the screens that do not give it', () => {
    render(<Harness />);
    fireEvent.click(tab('view_data'));
    expect(tab('view_data').getAttribute('aria-selected')).toBe('true');
  });
});

describe('retired: the list of the measurements the shop turned off', () => {
  it('under the view as before, unless the page shows it itself', () => {
    const { unmount } = render(<Harness template={withRetired} start={{ chest: 104 }} />);
    expect(screen.getByText('measurements.retired_title')).toBeTruthy();
    unmount();
    render(<Harness template={withRetired} start={{ chest: 104 }} retired={false} />);
    expect(screen.queryByText('measurements.retired_title')).toBeNull();
  });
});

describe('invalid: a required measurement left empty is marked in each view', () => {
  it('left out: no field is marked in any view', () => {
    render(<Harness />);
    for (const view of ['view_data_drawing', 'view_data', 'view_figure']) {
      fireEvent.click(tab(view));
      expect(marked()).toEqual([]);
    }
  });

  it('«بيانات ورسم» and «بيانات»: the named field, and only it', () => {
    render(<Harness invalid={new Set(['shoulder'])} />);
    fireEvent.click(tab('view_data_drawing'));
    expect(marked()).toEqual(['thobe-part-shoulder']);
    expect(document.getElementById('thobe-part-shoulder')!.className).toContain('border-danger');
    expect(document.getElementById('thobe-part-length')!.className).not.toContain('border-danger');
    fireEvent.click(tab('view_data'));
    expect(marked()).toEqual(['mdata-shoulder']);
    expect(document.getElementById('mdata-shoulder')!.className).toContain('border-danger');
  });

  it('the dress\'s «بيانات ورسم»: the same', () => {
    render(<Harness set="womens" invalid={new Set(['waist'])} />);
    fireEvent.click(tab('view_data_drawing'));
    expect(marked()).toEqual(['womens-field-waist']);
  });
});

describe('compactTabs: the views\' switch in one line on a phone', () => {
  it('left out: each button a third of the line, as before', () => {
    render(<Harness />);
    for (const view of ['view_data', 'view_figure', 'view_data_drawing']) {
      expect(tab(view).className).toContain('flex-1 px-4 text-base');
      expect(tab(view).className).not.toContain('whitespace-nowrap');
    }
  });

  it('given: each as wide as its name, never on two lines -- the same three buttons and the default\'s mark', () => {
    render(<Harness compactTabs />);
    for (const view of ['view_data', 'view_figure', 'view_data_drawing']) {
      expect(tab(view).className).toContain('flex-auto whitespace-nowrap px-2 text-sm');
      expect(tab(view).className).not.toContain('flex-1');
      expect(tab(view).className).toContain('h-11');
    }
    expect(tab('view_figure').textContent).toBe('measurements.view_figure(measurements.default_view_mark)');
  });
});

describe('stickyFigure: the drawing of «بيانات ورسم» stays in view while its fields scroll by', () => {
  const figureBox = () => document.querySelector('[data-thobe-art]')!.closest('svg')!.parentElement!;

  it('left out, with the shop\'s nine: the drawing is as tall as the columns, as before', () => {
    render(<Harness views={['data_drawing']} />);
    expect(figureBox().className).not.toContain('sticky');
  });

  it('given: it sticks, no taller than the room its box names (80% of the window where none does)', () => {
    render(<Harness views={['data_drawing']} stickyFigure />);
    expect(figureBox().className).toContain('@min-[760px]:sticky');
    expect(figureBox().className).toContain('max-h-[var(--figure-room,80vh)]');
  });

  it('the dress: its drawing sticks too', () => {
    const { unmount } = render(<Harness set="womens" views={['data_drawing']} />);
    expect(document.querySelector('figure')!.className).not.toContain('sticky');
    unmount();
    render(<Harness set="womens" views={['data_drawing']} stickyFigure />);
    expect(document.querySelector('figure')!.className).toContain('sticky');
  });
});
