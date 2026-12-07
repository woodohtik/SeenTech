// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: unknown) => (typeof o === 'string' ? k : o && typeof o === 'object' && 'count' in o ? `${k}:${(o as { count: number }).count}` : k), i18n: { language: 'ar' } }),
}));
vi.mock('../../measurements/ThobeStyleZones', () => ({ partLabelKey: (p: string) => `part.${p}` }));

import { MeasureParts } from './MeasureParts';

afterEach(cleanup);

const parts = ['neck', 'chest', 'sleeve', 'jabzor', 'cut'];
const show = (over: Partial<React.ComponentProps<typeof MeasureParts>> = {}) => {
  const onPick = vi.fn(); const onAll = vi.fn();
  const zones = { parts, counts: { neck: 2, chest: 1 }, values: {}, active: null, panelId: 'p', onPick } as any;
  render(<MeasureParts zones={zones} onAll={onAll} {...over} />);
  return { onPick, onAll };
};
const grid = () => document.querySelector('[data-measure-parts] .grid') as HTMLElement;

// seen-piece-measure-views-restore-task.md: «تفضيلات هذي القطعة» in the side column.
describe('a button for each part of the thobe, with how many of its options are chosen', () => {
  it('one row of the parts, the count in the heading, «عرض كل الخيارات» beside it', () => {
    const { onPick, onAll } = show();
    expect(grid().style.gridTemplateColumns).toBe('repeat(5, minmax(0, 1fr))');
    expect([...document.querySelectorAll('[data-part]')].map((b) => b.getAttribute('data-part'))).toEqual(parts);
    expect(document.querySelector('[data-measure-parts-count]')!.textContent).toBe('(3)');
    fireEvent.click(screen.getByRole('button', { name: 'part.neck، measurements.style_tap.mark_count:2' }));
    expect(onPick).toHaveBeenCalledWith('neck');
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.show_all' }));
    expect(onAll).toHaveBeenCalledTimes(1);
  });

  it('cols: a narrow column takes them in rows of three -- the same buttons, each name whole', () => {
    show({ cols: 3 });
    expect(grid().style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))');
    expect(document.querySelectorAll('[data-part]')).toHaveLength(5);
    for (const b of document.querySelectorAll('[data-part]')) expect(b.className).toContain('min-h-12');
  });

  it('compact (a short window): no heading -- «الكل» is the row\'s last button', () => {
    const { onAll } = show({ compact: true });
    expect(document.querySelector('h3')).toBeNull();
    expect(grid().style.gridTemplateColumns).toBe('repeat(6, minmax(0, 1fr))');
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.show_all' }));
    expect(onAll).toHaveBeenCalledTimes(1);
  });
});
