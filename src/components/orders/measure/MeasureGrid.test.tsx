// @vitest-environment jsdom
import React, { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}${JSON.stringify(o)}` : k), i18n: { language: 'ar' } }),
}));
vi.mock('../form/OrderWindow', () => ({ OrderWindow: (p: any) => (p.open ? <div role="dialog" aria-label={p.title}>{p.children}</div> : null) }));

import { resolveMeasurementTemplate } from '../../../constants/measurementTemplate';
import { useMeasurementInputs } from '../../measurements/useMeasurementInputs';
import type { Measurements } from '../../../types';
import { MeasureGrid, type MeasureGridHandle } from './MeasureGrid';
import { MeasureParts } from './MeasureParts';

afterEach(cleanup);

// The thobe's nine, as a shop that changed nothing has them.
const template = resolveMeasurementTemplate([], 'thobe');
let values: Measurements;
let handle: MeasureGridHandle | null;
function Host({ rows, invalid }: { rows?: number; invalid?: ReadonlySet<string> }) {
  const [v, setV] = useState<Measurements>({ length: 148 } as Measurements);
  values = v;
  const inputs = useMeasurementInputs({ template, values: v, onChange: setV, measurementUnit: 'cm' });
  const ref = useRef<MeasureGridHandle>(null);
  handle = ref.current;
  return <MeasureGrid ref={ref} inputs={inputs} fields={inputs.entered} measurementUnit="cm" cols={3} rows={rows} invalid={invalid} />;
}
const shown = () => [...document.querySelectorAll('[data-measure-grid-rows] [data-field]')].map((e) => e.getAttribute('data-field'));
const field = (key: string) => document.getElementById(`mline-${key}`) as HTMLInputElement;
const keys = template.filter((f) => f.slot > 0).map((f) => f.key);

// seen-quick-start-and-no-scroll-order-task.md, phase 4.
describe('the measurements as a grid that never leaves its box', () => {
  it('room for all nine: every one of them, each a labelled 48px field, no switch', () => {
    render(<Host rows={3} />);
    expect(shown()).toEqual(keys);
    expect(keys).toHaveLength(9);
    expect(document.querySelector('[data-measure-tiers]')).toBeNull();
    expect(field('length').value).toBe('148');
    expect(field('length').className).toContain('h-12');
    expect(field('shoulder').labels![0].textContent).toBe('measurements.part_label.shoulder');
    // The unit: said once, and as the empty field's hint.
    expect(field('shoulder').placeholder).toBe('measurements.unit_cm');
  });

  it('room for two rows: the first six, the rest a press away in the template\'s order', () => {
    render(<Host rows={2} />);
    expect(shown()).toEqual(keys.slice(0, 6));
    const tiers = screen.getByRole('group', { name: 'orders.fit.tiers_label' });
    const [basic, more] = [...tiers.querySelectorAll('button')];
    expect(basic.textContent).toBe('orders.fit.tier_basic{"count":6}');
    expect(more.textContent).toBe('orders.fit.tier_more{"count":3}');
    expect(basic.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(more);
    expect(shown()).toEqual(keys.slice(6));
    expect(more.getAttribute('aria-pressed')).toBe('true');
  });

  it('typing a measurement changes the customer\'s values, as the other views do', () => {
    render(<Host rows={3} />);
    fireEvent.change(field('shoulder'), { target: { value: '46.5' } });
    expect((values as any).shoulder).toBe(46.5);
  });

  it('Enter goes to the next measurement in the template\'s order, opening its page', async () => {
    render(<Host rows={2} />);
    const last = field(keys[5]);
    last.focus();
    fireEvent.keyDown(last, { key: 'Enter' });
    await waitFor(() => expect(shown()).toEqual(keys.slice(6)));
    await waitFor(() => expect(document.activeElement).toBe(field(keys[6])));
    // Shift+Enter: back to the one before, on the first page.
    fireEvent.keyDown(field(keys[6]), { key: 'Enter', shiftKey: true });
    await waitFor(() => expect(document.activeElement).toBe(field(keys[5])));
  });

  it('a required one left empty: its page is opened, its field marked and focused', async () => {
    const { rerender } = render(<Host rows={2} />);
    rerender(<Host rows={2} invalid={new Set([keys[7]])} />);
    const more = screen.getByRole('group', { name: 'orders.fit.tiers_label' }).querySelectorAll('button')[1];
    expect(more.className).toContain('text-danger');
    handle!.show(keys[7]);
    await waitFor(() => expect(document.activeElement).toBe(field(keys[7])));
    expect(field(keys[7]).getAttribute('aria-invalid')).toBe('true');
    expect(field(keys[6]).getAttribute('aria-invalid')).toBeNull();
  });

  it('a measurement\'s note: the button at the row\'s end, for the one last typed in', () => {
    render(<Host rows={3} />);
    const note = document.querySelector('[data-measure-note]') as HTMLButtonElement;
    expect(note.disabled).toBe(true);
    fireEvent.focus(field('shoulder'));
    expect(note.disabled).toBe(false);
    expect(note.getAttribute('aria-label')).toBe('measurements.field_note_label{"name":"measurements.part_label.shoulder"}');
    fireEvent.click(note);
    const box = screen.getByRole('dialog').querySelector('input')!;
    fireEvent.change(box, { target: { value: 'كتف مائل' } });
    expect((values as any).fieldNotes).toEqual({ shoulder: 'كتف مائل' });
    // The field with a note carries its mark.
    expect(field('shoulder').labels![0].querySelector('[data-has-note]')).toBeTruthy();
    expect(field('length').labels![0].querySelector('[data-has-note]')).toBeNull();
  });
});

describe('«تفضيلات هذي القطعة» in the panel', () => {
  const zones = { parts: ['neck', 'chest', 'sleeve'], counts: { neck: 2, chest: 0, sleeve: 1 }, values: {}, active: null, panelId: 'p1', onPick: vi.fn() } as any;

  it('a button for each part with how many are chosen; pressing one opens its window', () => {
    const onAll = vi.fn();
    render(<MeasureParts zones={zones} onAll={onAll} />);
    const parts = [...document.querySelectorAll('[data-part]')] as HTMLButtonElement[];
    expect(parts.map((b) => b.getAttribute('data-part'))).toEqual(['neck', 'chest', 'sleeve']);
    expect(parts[0].getAttribute('aria-label')).toBe('measurements.style_part.neck، measurements.style_tap.mark_count{"count":2}');
    expect(parts[1].getAttribute('aria-label')).toBe('measurements.style_part.chest');
    expect(parts[1].textContent).toContain('—');
    expect(parts[0].getAttribute('aria-controls')).toBe('p1');
    fireEvent.click(parts[2]);
    expect(zones.onPick).toHaveBeenCalledWith('sleeve');
    // How many in all, and the whole list in a window.
    expect(document.querySelector('[data-measure-parts-count]')!.textContent).toBe('(3)');
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.show_all' }));
    expect(onAll).toHaveBeenCalledTimes(1);
  });

  it('a short window: no line for the name -- «الكل» is the row\'s last button', () => {
    const onAll = vi.fn();
    render(<MeasureParts zones={zones} onAll={onAll} compact />);
    expect(document.querySelector('h3')).toBeNull();
    const row = document.querySelector('[data-measure-parts] .grid')!;
    expect(row.children).toHaveLength(4);
    fireEvent.click(row.lastElementChild!);
    expect(onAll).toHaveBeenCalledTimes(1);
  });
});
