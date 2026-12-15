// @vitest-environment jsdom
import React, { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
// The window says «a phone»: a box that decides by its own room does not listen to it.
vi.mock('../../../lib/useMediaQuery', () => ({ useMediaQuery: () => false }));
vi.mock('../../../hooks/useMeasurementTemplate', () => ({
  useMeasurementTemplate: () => ({ template: [], settings: { enabledViews: ['data', 'data_drawing', 'figure'], defaultView: 'data_drawing' } }),
}));
vi.mock('./CompactMeasurements', () => ({ CompactMeasurements: () => <div data-testid="measures" /> }));
vi.mock('../../orders/measure/PrefsStage', () => ({ PrefsStage: () => <div data-testid="prefs" /> }));

import { MeasureWorkspace, useMeasureViews } from './MeasureWorkspace';

afterEach(cleanup);
let got: ReturnType<typeof useMeasureViews>;

function Probe({ width, height }: { width: number; height: number }) {
  const box = useRef<HTMLDivElement>(null);
  got = useMeasureViews({ dress: false, showMeasurements: true, box, boxSize: { w: width, h: height } });
  return <div ref={box} />;
}

// seen-order-measure-inline-task.md, phase 1: the measurements and the preferences decide by the room their box has,
// not by the window's width -- on the new order's page the box is a part of it.
describe('a box that decides by its own room', () => {
  it('760px and wider: side by side; narrower: two tabs', () => {
    render(<Probe width={760} height={400} />);
    expect(got.wide).toBe(true);
    cleanup();
    render(<Probe width={759} height={400} />);
    expect(got.wide).toBe(false);
  });
  it('«رسومي» around the thobe from 700px of the box', () => {
    render(<Probe width={700} height={400} />);
    expect(got.aroundRoom).toBe(true);
    cleanup();
    render(<Probe width={699} height={400} />);
    expect(got.aroundRoom).toBe(false);
  });
  it('a box under 400px high is a short one', () => {
    render(<Probe width={360} height={399} />);
    expect(got.low).toBe(true);
    cleanup();
    render(<Probe width={360} height={477} />);
    expect(got.low).toBe(false);
  });
  it('the preferences\' column is a share of the box: clamp(320px, 44%, 480px)', () => {
    render(<MeasureWorkspace wide boxed tab="measures" onAll={() => {}} panel extras={<span />}
      measures={{ dress: false, template: [], view: 'data', values: {}, onChange: () => {}, measurementUnit: 'cm' }} />);
    const work = document.querySelector('[data-measure-fields]')!.parentElement!;
    expect(work.className).toContain('grid-cols-[minmax(0,1fr)_clamp(320px,44%,480px)]');
  });
});
