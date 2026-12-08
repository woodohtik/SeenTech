// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BASIC_MEASUREMENT_KEYS } from '../constants/measurementFields';

// seen-voice-measure-fractions-task.md, phase 2: the wizard tries the recognizer's readings in order and
// takes the first it understands; when it understands none, it shows what was heard under «ما فهمت».
type Speech = { isSupported: boolean; isListening: boolean; transcript: string | null; alternatives: string[]; error: string | null; start: () => void; stop: () => void };
const speech: Speech = { isSupported: true, isListening: false, transcript: null, alternatives: [], error: null, start: vi.fn(), stop: vi.fn() };
vi.mock('../hooks/useSpeechRecognition', () => ({ useSpeechRecognition: () => ({ ...speech }) }));
// The spoken prompt is always Arabic (i18n.getFixedT('ar')): its words are not this test's subject.
vi.mock('i18next', () => ({ default: { getFixedT: () => (key: string) => key } }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, a?: unknown, b?: unknown) => {
      const options = (typeof a === 'object' && a ? a : b) as { text?: string } | undefined;
      return options?.text !== undefined ? `${key}|${options.text}` : key;
    },
  }),
}));

import VoiceMeasurementWizard from './VoiceMeasurementWizard';

const FIRST = BASIC_MEASUREMENT_KEYS[0];
const onChange = vi.fn();
const view = (unit: 'cm' | 'inch' = 'cm') => <VoiceMeasurementWizard values={{} as never} onChange={onChange} onClose={vi.fn()} measurementUnit={unit} />;

/** What the recognizer gives back for the field being asked. */
function hear(page: ReturnType<typeof render>, alternatives: string[], unit: 'cm' | 'inch' = 'cm') {
  speech.transcript = alternatives[0] ?? '';
  speech.alternatives = alternatives;
  speech.error = null;
  page.rerender(view(unit));
}

beforeEach(() => {
  // jsdom has no speech: the prompt is skipped and listening starts at once.
  (globalThis as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class { lang = ''; onend: unknown = null; onerror: unknown = null; constructor(public text: string) {} };
  Object.assign(speech, { transcript: null, alternatives: [], error: null, isListening: false });
  onChange.mockClear();
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('the voice wizard and what the recognizer heard', () => {
  it('takes the first reading it understands, not only the first reading', () => {
    const page = render(view());
    expect(speech.start).toHaveBeenCalledTimes(1);
    hear(page, ['سبعة وخمسين ونسخة', '57 ونص', '57 وربع']);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ [FIRST]: 57.5 });
    expect(screen.queryByText('measurements.voice_wizard_no_understand')).toBeNull();
    expect(document.querySelector('[data-voice-heard]')).toBeNull();
  });

  it('keeps the first reading when it is understood', () => {
    const page = render(view());
    hear(page, ['57 وربع', '57 ونص']);
    expect(onChange).toHaveBeenCalledWith({ [FIRST]: 57.25 });
  });

  it('stores an inch shop\'s «57 إلا ربع» as 56.75 inches', () => {
    const page = render(view('inch'));
    hear(page, ['57 الا ربع'], 'inch');
    expect(onChange).toHaveBeenCalledWith({ [FIRST]: 144.145 }); // 56.75 x 2.54
  });

  it('asks again when no reading is understood, and shows the first reading under the message', () => {
    const page = render(view());
    hear(page, ['سبعة وخمسين وثلث', '57 وثلث']);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('measurements.voice_wizard_no_understand')).toBeTruthy();
    const heard = document.querySelector('[data-voice-heard]');
    expect(heard?.textContent).toBe('measurements.voice_wizard_heard|سبعة وخمسين وثلث');
  });

  it('with a recognizer that gives no list, reads the transcript alone', () => {
    const page = render(view());
    speech.transcript = '57 ونص';
    speech.alternatives = [];
    page.rerender(view());
    expect(onChange).toHaveBeenCalledWith({ [FIRST]: 57.5 });
  });

  it('shows nothing heard when nothing was said, and clears the line on a new try', () => {
    const page = render(view());
    hear(page, ['كلام']);
    expect(document.querySelector('[data-voice-heard]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'measurements.voice_wizard_retry' }));
    expect(document.querySelector('[data-voice-heard]')).toBeNull();
    expect(speech.start).toHaveBeenCalledTimes(2);

    Object.assign(speech, { transcript: null, alternatives: [], error: 'no-speech' });
    page.rerender(view());
    expect(screen.getByText('measurements.voice_wizard_no_understand')).toBeTruthy();
    expect(document.querySelector('[data-voice-heard]')).toBeNull();
  });
});
