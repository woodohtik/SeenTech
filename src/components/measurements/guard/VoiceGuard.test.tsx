// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { BASIC_MEASUREMENT_KEYS } from '../../../constants/measurementFields';
import type { Measurements } from '../../../types';

// seen-measure-guard-task.md, phase 3: by voice, an unusual number holds the wizard on its field. It says
// «المقاس غير معتاد. قله مرة ثانية أو اضغط تأكيد», shows the number and why, with «تأكيد», «أعد» and the fix.
type Speech = { isSupported: boolean; isListening: boolean; transcript: string | null; alternatives: string[]; error: string | null; start: () => void; stop: () => void };
const speech: Speech = { isSupported: true, isListening: false, transcript: null, alternatives: [], error: null, start: vi.fn(), stop: vi.fn() };
vi.mock('../../../hooks/useSpeechRecognition', () => ({ useSpeechRecognition: () => ({ ...speech }) }));
vi.mock('i18next', () => ({ default: { getFixedT: () => (key: string) => key } }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && typeof o === 'object' ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
vi.mock('../../../hooks/useMeasurementTemplate', async () => {
  const m = await import('../../../constants/measurementTemplate');
  return { useMeasurementTemplate: (_s: string, given?: unknown) => ({ template: given ?? m.resolveMeasurementTemplate([], 'thobe'), settings: {} }) };
});

const { default: VoiceMeasurementWizard } = await import('../../VoiceMeasurementWizard');
const { MeasureGuardProvider } = await import('./MeasureGuard');
const { useMeasureGuard } = await import('./useMeasureGuard');

const [FIRST, SECOND] = BASIC_MEASUREMENT_KEYS;
const onChange = vi.fn();
const spoken: string[] = [];

function Harness() {
  const [values, setValues] = useState<Measurements>({} as Measurements);
  const change = (v: Measurements) => { onChange(v); setValues(v); };
  const guard = useMeasureGuard({ set: 'thobe', values, saved: {}, unit: 'inch', onChange: change as (v: never) => void, onConfirm: vi.fn() });
  return (
    <MeasureGuardProvider guard={guard}>
      <VoiceMeasurementWizard values={values} onChange={change} onClose={vi.fn()} measurementUnit="inch" />
    </MeasureGuardProvider>
  );
}
function hear(page: ReturnType<typeof render>, text: string) {
  speech.transcript = text;
  speech.alternatives = [text];
  page.rerender(<Harness />);
}
const hold = () => document.querySelector(`[data-voice-guard="${FIRST}"]`);
const asked = (key: string) => spoken.includes('قل مقاس measurements.' + key) || spoken.some((s) => s.startsWith('قل مقاس') && s.includes(key));

beforeEach(() => {
  vi.useFakeTimers();
  spoken.length = 0;
  (globalThis as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class { lang = ''; onend: unknown = null; onerror: unknown = null; constructor(public text: string) {} };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak: (u: { text: string }) => spoken.push(u.text), cancel: vi.fn() } });
  Object.assign(speech, { transcript: null, alternatives: [], error: null, isListening: false });
  onChange.mockClear();
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

describe('an unusual number heard', () => {
  it('holds the wizard on its field and says why, instead of moving on', () => {
    const page = render(<Harness />);
    hear(page, '445'); // inches: a lost decimal point, 44½ offered
    act(() => { vi.advanceTimersByTime(3000); });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(hold()).not.toBeNull();
    expect(hold()!.textContent).toContain('measurements.guard.decimal');
    expect(hold()!.querySelector(`[data-guard-fix="${FIRST}"]`)).not.toBeNull();
    expect(spoken.at(-1)).toBe('measurements.guard.voice_say');
    expect(asked(SECOND)).toBe(false);
  });

  it('its fix stores the fixed number and moves on', () => {
    const page = render(<Harness />);
    hear(page, '445');
    act(() => { fireEvent.click(hold()!.querySelector(`[data-guard-fix="${FIRST}"]`)!); });
    expect(onChange.mock.calls.at(-1)![0][FIRST]).toBeCloseTo(44.5 * 2.54);
    expect(hold()).toBeNull();
    expect(asked(SECOND)).toBe(true);
  });

  it('«تأكيد» keeps the number as heard and moves on', () => {
    const page = render(<Harness />);
    hear(page, '445');
    act(() => { fireEvent.click(document.querySelector('[data-voice-confirm]')!); });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(hold()).toBeNull();
    expect(asked(SECOND)).toBe(true);
  });

  it('«أعد» listens again for the same field', () => {
    const page = render(<Harness />);
    hear(page, '445');
    const starts = (speech.start as ReturnType<typeof vi.fn>).mock.calls.length;
    act(() => { fireEvent.click(document.querySelector('[data-voice-again]')!); });
    expect(hold()).toBeNull();
    expect((speech.start as ReturnType<typeof vi.fn>).mock.calls.length).toBe(starts + 1);
    expect(asked(SECOND)).toBe(false);
  });

  it('a usual number moves on as before', () => {
    const page = render(<Harness />);
    hear(page, '57');
    expect(hold()).toBeNull();
    act(() => { vi.advanceTimersByTime(2000); });
    expect(asked(SECOND)).toBe(true);
  });
});
