// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import MeasurementFigureForm from './MeasurementFigureForm';
import { resolveMeasurementTemplate } from '../../constants/measurementTemplate';
import type { FigureStyleZones } from './ThobeStyleZones';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

// seen-thobe-tap-style-prefs-task.md, phase 3 item 4: the marks on the measurement drawing, the boxes clear of them.
afterEach(cleanup);
const template = resolveMeasurementTemplate([], 'thobe');
const zones = (over: Partial<FigureStyleZones> = {}): FigureStyleZones => ({
  values: { collarType: 'classic' }, parts: ['neck', 'chest', 'sleeve', 'closure', 'cutting'], counts: { neck: 1 },
  active: null, panelId: 'prefs', onPick: vi.fn(), ...over,
});
const box = (el: Element) => {
  const s = (el as HTMLElement).style;
  return { x: parseFloat(s.left), y: parseFloat(s.top) };
};

describe.each([['wide', 800], ['phone', 390]] as const)('the figure view, %s', (_name, width) => {
  it('draws the thobe as chosen, with a mark for each part; pressing one picks it', () => {
    const z = zones();
    const { container } = render(<MeasurementFigureForm values={{}} onChange={() => {}} measurementUnit="cm" template={template} layoutWidth={width} styleZones={z} />);
    expect(container.querySelector('[data-collar="classic"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-mark]')).toHaveLength(5);
    fireEvent.click(container.querySelector('[data-mark="sleeve"]')!);
    expect(z.onPick).toHaveBeenCalledWith('sleeve');
    fireEvent.click(container.querySelector('[data-zone="chest"]')!);
    expect(z.onPick).toHaveBeenCalledWith('chest');
  });

  it('no measurement box or number sits on a mark', () => {
    const { container } = render(<MeasurementFigureForm values={{}} onChange={() => {}} measurementUnit="cm" template={template} layoutWidth={width} styleZones={zones()} />);
    const marks = [...container.querySelectorAll('[data-mark]')].map(box);
    if (width >= 640) {
      // The boxes (centred on left/top, `width` by `minHeight`) keep clear of the marks' 44px squares.
      const chips = [...container.querySelectorAll('[data-figure-chip]')].map((el) => {
        const st = (el as HTMLElement).style;
        return { x: parseFloat(st.left), y: parseFloat(st.top), w: parseFloat(st.width), h: parseFloat(st.minHeight) };
      });
      expect(chips.length).toBeGreaterThan(3);
      for (const m of marks) for (const c of chips) {
        expect(Math.abs(m.x - c.x) >= (44 + c.w) / 2 - 0.5 || Math.abs(m.y - c.y) >= (44 + c.h) / 2 - 0.5).toBe(true);
      }
    } else {
      // The phone's round number buttons and the marks: at least 44px between centres.
      const numbers = [...container.querySelectorAll('[data-figure-layout="phone"] button[aria-pressed]')].map(box);
      expect(numbers.length).toBeGreaterThan(3);
      for (const m of marks) for (const n of numbers) expect(Math.hypot(m.x - n.x, m.y - n.y)).toBeGreaterThanOrEqual(43.5);
    }
  });

  it('read only: no marks, no areas', () => {
    const { container } = render(<MeasurementFigureForm readOnly values={{}} onChange={() => {}} measurementUnit="cm" template={template} layoutWidth={width} styleZones={zones()} />);
    expect(container.querySelector('[data-mark], [data-zone]')).toBeNull();
  });
});
