// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import PenSamplesPage from './PenSamplesPage';
import { penSamplesOpen, PEN_SAMPLES_TOKEN } from '../../public/MeasurementsTokenPage';
import { parseSampleFile, PEN_PROMPTS } from '../../../lib/pen/samples';

// seen-measure-pen-task.md, phase 0: the page where the handwriting samples are written.

// jsdom has no PointerEvent: without one the pointer's type never reaches the page.
if (typeof window.PointerEvent === 'undefined') {
  class PointerEventStub extends MouseEvent {
    pointerId: number; pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerId = init.pointerId ?? 0; this.pointerType = init.pointerType ?? ''; }
  }
  (window as unknown as { PointerEvent: unknown }).PointerEvent = PointerEventStub;
}
const blobText = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsText(b); });

describe('the address', () => {
  it('is /measurements/pen-samples, open on staging and in development, never in production', () => {
    expect(PEN_SAMPLES_TOKEN).toBe('pen-samples');
    expect(['staging', 'development', 'production'].map(penSamplesOpen)).toEqual([true, true, false]);
  });
});

describe('the samples page', () => {
  let saved: Blob | null = null;
  beforeEach(() => {
    localStorage.clear();
    saved = null;
    HTMLCanvasElement.prototype.getContext = (() => null) as never;
    Element.prototype.setPointerCapture = () => {};
    URL.createObjectURL = ((b: Blob) => { saved = b; return 'blob:x'; }) as never;
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  const write = (pad: HTMLElement, x = 10) => {
    fireEvent.pointerDown(pad, { pointerId: 1, pointerType: 'pen', clientX: x, clientY: 10 });
    fireEvent.pointerMove(pad, { pointerId: 1, pointerType: 'pen', clientX: x + 5, clientY: 30 });
    fireEvent.pointerUp(pad, { pointerId: 1, pointerType: 'pen', clientX: x + 5, clientY: 30 });
  };

  it('asks who writes and in which digits, then shows the first of the 40', () => {
    render(<PenSamplesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'كاتب 2' }));
    expect(screen.getByText(/1 من 40/)).toBeTruthy();
    expect(screen.getByText(PEN_PROMPTS[0].text)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'التالي' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('ink makes «التالي» go; the file it saves has the strokes, by measurement, and no name', async () => {
    render(<PenSamplesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'كاتب 1' }));
    write(screen.getByLabelText('مكان الكتابة'));
    fireEvent.click(screen.getByRole('button', { name: 'التالي' }));
    expect(screen.getByText(/2 من 40/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'احفظ اللي انكتب لين الحين' }));
    const file = parseSampleFile(await blobText(saved!));
    expect(file).toMatchObject({ version: 1, set: 'w', writer: 'كاتب 1', device: { pointer: 'pen' } });
    expect(file.samples.map((s) => s.id)).toEqual([PEN_PROMPTS[0].id]);
    expect(file.samples[0].strokes).toHaveLength(1);
    expect(file.samples[0].strokes[0].length).toBeGreaterThan(1);
  });

  it('a reload loses nothing: the ink is kept on the device as it is written', () => {
    const first = render(<PenSamplesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'كاتب 3' }));
    write(screen.getByLabelText('مكان الكتابة'));
    fireEvent.click(screen.getByRole('button', { name: 'التالي' }));
    first.unmount();
    render(<PenSamplesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'كاتب 3' }));
    expect(screen.getByText(/2 من 40/)).toBeTruthy();
    expect(screen.getByText(/انكتب 1 من 40/)).toBeTruthy();
  });

  it('once a pen has written, a touch (the palm) writes nothing', () => {
    render(<PenSamplesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'كاتب 1' }));
    const pad = screen.getByLabelText('مكان الكتابة');
    write(pad);
    fireEvent.click(screen.getByRole('button', { name: 'امسح' }));
    fireEvent.pointerDown(pad, { pointerId: 2, pointerType: 'touch', clientX: 40, clientY: 40 });
    fireEvent.pointerUp(pad, { pointerId: 2, pointerType: 'touch', clientX: 40, clientY: 40 });
    expect((screen.getByRole('button', { name: 'التالي' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
