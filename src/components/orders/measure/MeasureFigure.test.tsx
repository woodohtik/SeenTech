// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../measurements/ThobeFigureArt', () => ({ default: (p: any) => <div data-testid="thobe-art">{p.children}</div> }));
const board = vi.fn();
vi.mock('../../measurements/ThobeFigureBoard', () => ({ default: (p: any) => { board(p); return <div data-testid="board" data-width={p.width} />; } }));
vi.mock('../../measurements/FigureDims', () => ({ default: (p: any) => <i data-testid="dims" data-key={p.activeKey} /> }));
vi.mock('../../measurements/DressArt', () => ({ default: () => <g data-testid="dress-art" />, DRESS_AT: { bust: { x: 50, y: 30 }, waist: { x: 50, y: 45 } } }));
vi.mock('../../measurements/figureGeometry', () => ({ thobeFieldAt: (f: any) => (f.key === 'length' ? { x: 1, y: 1 } : null), thobeFieldGeometry: () => ({}) }));
vi.mock('../../measurements/ThobeStyleZones', () => ({
  ZoneShapes: (p: any) => <button onClick={() => p.onPick('neck')}>zone-neck</button>,
  ZoneMarks: () => <i data-testid="marks" />,
}));
let chosen: string[] = [];
vi.mock('../../measurements/StyleCallouts', () => ({
  chosenStyleGroups: () => chosen,
  CalloutLeads: () => <i data-testid="leads" />,
  StyleCalloutStage: (p: any) => <div data-testid="cards-beside" data-gutter={p.gutter}>{p.children}</div>,
  StylePrefsStrip: (p: any) => <div data-testid="strip" data-expandable={String(p.expandable)} />,
}));
vi.mock('../../measurements/StyleFigurePicker', () => ({ StyleArtCaption: () => <p>caption</p> }));
vi.mock('../../measurements/figureStyleZones', () => ({ STYLE_ANCHORS: { collarType: { side: 'L' }, cuffType: { side: 'R' } } }));

import { MeasureFigure, onThobe } from './MeasureFigure';

afterEach(() => { cleanup(); chosen = []; board.mockReset(); });

const zones = { parts: ['neck'], counts: {}, values: {}, active: null, panelId: 'p', onPick: vi.fn() } as any;
const show = (over: Partial<React.ComponentProps<typeof MeasureFigure>> = {}) => {
  const onAll = vi.fn(); const onPickField = vi.fn();
  render(<MeasureFigure stageRef={React.createRef()} box={{ w: 760, h: 400 }} kind="thobe" zones={zones} values={{}} measurementUnit="cm"
    board={null} strip="line" onAll={onAll} onPickField={onPickField} {...over} />);
  return { onAll, onPickField };
};
const thobe = () => document.querySelector('[data-measure-thobe]') as HTMLElement | null;

// seen-quick-start-and-no-scroll-order-task.md, phase 4.
describe('the piece page\'s drawing, as tall as its room', () => {
  it('nothing chosen: the thobe as tall as the room less the line under it, its parts to press', () => {
    show();
    // (400 - 50) x 0.88
    expect(thobe()!.style.width).toBe('308px');
    fireEvent.click(screen.getByText('zone-neck'));
    expect(zones.onPick).toHaveBeenCalledWith('neck');
    expect(document.querySelector('[data-measure-strip]')).toBeTruthy();
    expect(screen.getByTestId('strip').getAttribute('data-expandable')).toBe('false');
    expect(screen.queryByTestId('cards-beside')).toBeNull();
  });

  it('room for the cards: on both sides with their arrows, the thobe the whole height, no line under it', () => {
    chosen = ['collarType', 'cuffType'];
    show();
    expect(screen.getByTestId('cards-beside').getAttribute('data-gutter')).toBe('44');
    expect(thobe()!.style.width).toBe('352px');
    expect(screen.getByTestId('leads')).toBeTruthy();
    expect(document.querySelector('[data-measure-strip]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'measurements.style_tap.show_all' })).toBeNull();
  });

  it('where the panel is another tab (a phone), «الكل» is under the thobe -- also when the cards are beside it', () => {
    const { onAll } = show({ strip: 'all' });
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.show_all' }));
    expect(onAll).toHaveBeenCalledTimes(1);
    cleanup();
    chosen = ['collarType', 'cuffType'];
    show({ strip: 'all' });
    expect(screen.getByTestId('cards-beside')).toBeTruthy();
    expect(screen.queryByTestId('strip')).toBeNull();
    expect(screen.getByRole('button', { name: 'measurements.style_tap.show_all' })).toBeTruthy();
    // Its line has its height: the thobe is (400 - 50) x 0.88.
    expect(thobe()!.style.width).toBe('308px');
  });

  it('the shop\'s «رسومي» view where it fits: the measurements written on the thobe, typed in place', () => {
    const inputs = {
      entered: [{ key: 'length', kind: 'builtin', slot: 1 }, { key: 'own', kind: 'custom', slot: 2 }], active: null, fieldOf: {}, inputs: { current: {} },
      display: () => '57', valueOf: () => 57, noteOf: () => '', setActive: vi.fn(), type: vi.fn(), leave: vi.fn(), onKeyDown: () => () => undefined,
    } as any;
    show({ board: { width: 700, beside: false }, inputs, missing: new Set(['length']) });
    expect(screen.getByTestId('board').getAttribute('data-width')).toBe('700');
    const given = board.mock.calls.at(-1)![0];
    expect(given.idPrefix).toBe('mline');
    // Only the measurements that have a place on the thobe; the rest stay in the panel.
    expect(given.fields.map((f: any) => f.field.key)).toEqual(['length']);
    expect(given.fields[0]).toMatchObject({ value: '57', filled: true, missing: true });
    expect(onThobe(inputs.entered[0])).toBe(true);
    expect(onThobe(inputs.entered[1])).toBe(false);
    expect(document.querySelector('[data-measure-board]')).toBeTruthy();
    expect(document.querySelector('[data-measure-strip]')).toBeNull();
    expect(screen.queryByText('caption')).toBeNull();
  });

  it('women\'s: the dress with its numbers; pressing one goes to its measurement', () => {
    const inputs = { entered: [{ key: 'bust', kind: 'builtin', slot: 1 }, { key: 'waist', kind: 'builtin', slot: 2 }, { key: 'own', kind: 'custom', slot: 3 }], active: 'waist', fieldOf: {} } as any;
    const { onPickField } = show({ kind: 'dress', zones: undefined, inputs, box: { w: 500, h: 420 } });
    const svg = document.querySelector('[data-measure-dress]')!;
    expect(svg.getAttribute('width')).toBe('420');
    const marks = [...svg.querySelectorAll('[data-dress-mark]')];
    expect(marks.map((m) => m.getAttribute('data-dress-mark'))).toEqual(['bust', 'waist']);
    fireEvent.click(marks[0]);
    expect(onPickField).toHaveBeenCalledWith('bust');
    expect(screen.queryByText('zone-neck')).toBeNull();
    expect(document.querySelector('[data-measure-strip]')).toBeNull();
  });

  it('not measured yet: nothing is drawn at a made-up size', () => {
    show({ box: { w: 0, h: 0 } });
    expect(thobe()).toBeNull();
  });
});
