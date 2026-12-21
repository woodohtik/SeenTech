// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import StyleFigurePicker from './StyleFigurePicker';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

// seen-thobe-tap-style-prefs-task.md, phase 6 item 2.
afterEach(cleanup);
const NECK = 'measurements.style_tap.part_title:measurements.style_part.neck';
const group = (key: string) => screen.queryByRole('group', { name: `measurements.style_group.${key}` });

function Harness({ initial = {}, onChange = () => {}, ...rest }: { initial?: Record<string, string>; onChange?: (k: string, v: string) => void } & Partial<React.ComponentProps<typeof StyleFigurePicker>>) {
  const [v, setV] = useState<Record<string, string>>(initial);
  return <StyleFigurePicker values={v} styleRows={[]} onChange={(k, val) => { onChange(k, val); setV((p) => ({ ...p, [k]: val })); }} {...rest} />;
}

describe('the thobe to press', () => {
  it('the neck\'s mark opens a window with the neck\'s three groups only', () => {
    render(<Harness />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: NECK }));
    expect(screen.getByRole('dialog').id).toBe(screen.getByRole('button', { name: NECK, hidden: true }).getAttribute('aria-controls'));
    expect(group('collarType')).toBeTruthy();
    expect(group('collarTip')).toBeTruthy();
    expect(group('collarPadding')).toBeTruthy();
    expect(group('pocketShape')).toBeNull();
    expect(group('cuffStyle')).toBeNull();
  });

  it('pressing the drawing\'s area opens the same part', () => {
    const { container } = render(<Harness />);
    fireEvent.click(container.querySelector('[data-zone="closure"]')!);
    expect(group('jabzorShape')).toBeTruthy();
    expect(group('collarType')).toBeNull();
  });

  it('a choice reaches onChange under its own key, the thobe is drawn with it, and the mark counts it', () => {
    const onChange = vi.fn();
    const { container } = render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: NECK }));
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.collarType.classic' }));
    expect(onChange).toHaveBeenCalledWith('collarType', 'classic');
    expect(container.querySelector('[data-collar="classic"]')).toBeTruthy();
    expect(screen.getByRole('button', { name: `${NECK}، measurements.style_tap.mark_count:1` })).toBeTruthy();
  });

  it("the mark counts a choice written into the same object (the order form's line: react-hook-form changes it in place)", () => {
    const line: Record<string, string> = {};
    const rows: never[] = []; // the shop's rows: the same array from one render to the next
    const { rerender } = render(<StyleFigurePicker values={line} styleRows={rows} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: NECK })).toBeTruthy();
    line.collarType = 'classic';
    rerender(<StyleFigurePicker values={line} styleRows={rows} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: `${NECK}، measurements.style_tap.mark_count:1` })).toBeTruthy();
  });

  it('«مسح تفضيلات الرقبة» takes the part\'s choices back', () => {
    const onChange = vi.fn();
    render(<Harness initial={{ collarType: 'classic', pocketShape: 'flap' }} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /measurements\.style_part\.neck/ }));
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.clear_part:measurements.style_part.neck' }));
    expect(onChange.mock.calls).toEqual([['collarType', ''], ['collarTip', ''], ['collarPadding', '']]);
  });

  it('Esc closes the window and puts the focus back on the mark', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame'] });
    render(<Harness />);
    const mark = screen.getByRole('button', { name: NECK });
    fireEvent.click(mark);
    expect(mark.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(document, { key: 'Escape' });
    act(() => { vi.runAllTimers(); });
    expect(group('collarType')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(mark);
    vi.useRealTimers();
  });

  it('a part whose groups the shop hid has no mark and no area', () => {
    const { container } = render(<Harness styleGroups={[{ group_key: 'cuttingType', hidden: true }]} />);
    expect(container.querySelector('[data-mark="cutting"]')).toBeNull();
    expect(container.querySelector('[data-zone="cutting"]')).toBeNull();
    expect(container.querySelector('[data-mark="neck"]')).toBeTruthy();
  });

  it('read only: the thobe as chosen, without areas or marks', () => {
    const { container } = render(<Harness readOnly initial={{ pocketType: 'none' }} />);
    expect(container.querySelector('[data-mark]')).toBeNull();
    expect(container.querySelector('[data-zone]')).toBeNull();
    expect(container.querySelector('[data-style-part="pocket"]')).toBeNull();
  });

  it('«عرض كل الخيارات» shows the whole list, and back', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.show_all' }));
    expect(group('collarType')).toBeTruthy();
    expect(group('cuttingType')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.show_figure' }));
    expect(group('collarType')).toBeNull();
  });

  it('the padding and the cut are named under the thobe', () => {
    const { container } = render(<Harness initial={{ cuttingType: 'saudi' }} />);
    expect(container.querySelector('[data-style-caption]')?.textContent).toContain('measurements.style.cuttingType.saudi');
  });
});

// The update of 7 December: what is chosen shows around the thobe; no panel, no list, no part buttons under it.
describe('what is chosen, around the small thobe', () => {
  it.each([[358], [571]])('no room beside it (a box %ipx wide): one line under the thobe; a chip opens its part\'s window', (w) => {
    const { container } = render(<Harness layoutWidth={w} initial={{ pocketShape: 'flap' }} />);
    expect(container.querySelector('[data-style-callouts="beside"]')).toBeNull();
    expect(container.querySelector('[data-callout-leads]')).toBeNull();
    fireEvent.click(container.querySelector('[data-strip-chip="pocketShape"]')!);
    expect(group('pocketShape')).toBeTruthy();
    expect(group('collarType')).toBeNull();
  });

  it('room on both sides: a card for each chosen one, no dot or line on the thobe, and no line under it', () => {
    const { container } = render(<Harness layoutWidth={572} initial={{ collarType: 'classic', pocketShape: 'flap' }} />);
    expect(container.querySelector('[data-callout-side="L"] [data-callout="collarType"]')).toBeTruthy();
    expect(container.querySelector('[data-callout-side="R"] [data-callout="pocketShape"]')).toBeTruthy();
    expect(container.querySelector('[data-callout-leads], [data-lead], [data-callout-lines]')).toBeNull();
    expect(container.querySelector('[data-style-strip]')).toBeNull();
    fireEvent.click(container.querySelector('[data-callout="collarType"]')!);
    expect(group('collarTip')).toBeTruthy();
  });

  it('nothing chosen: no card, no arrow, no line of chips (the hint is at the top)', () => {
    const { container } = render(<Harness layoutWidth={700} />);
    expect(container.querySelector('[data-callout], [data-lead], [data-style-strip]')).toBeNull();
    expect(container.textContent).toContain('measurements.style_tap.hint');
  });

  it('a choice made in the window shows around the thobe at once', () => {
    const { container } = render(<Harness layoutWidth={700} />);
    fireEvent.click(screen.getByRole('button', { name: NECK }));
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.collarType.classic' }));
    expect(container.querySelector('[data-callout="collarType"]')).toBeTruthy();
  });

  it('read only: no cards, no line, no window', () => {
    const { container } = render(<Harness readOnly layoutWidth={700} initial={{ collarType: 'classic' }} />);
    expect(container.querySelector('[data-callout], [data-lead], [data-style-strip]')).toBeNull();
  });
});
