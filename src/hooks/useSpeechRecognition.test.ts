// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import { test, expect, vi, beforeEach, afterEach } from 'vitest';
import { useSpeechRecognition } from './useSpeechRecognition';

class MockSpeechRecognition {
  lang = '';
  continuous = false;
  interimResults = false;
  onresult: ((e: any) => void) | null = null;
  onerror: ((e: any) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  abort = vi.fn();
}

let instances: MockSpeechRecognition[];
beforeEach(() => {
  instances = [];
  // Regular function (not arrow): vitest 5 mocks must be constructible for `new`.
  (window as any).SpeechRecognition = vi.fn(function () {
    const inst = new MockSpeechRecognition();
    instances.push(inst);
    return inst;
  });
});
afterEach(() => { delete (window as any).SpeechRecognition; });

test('isSupported is false when neither SpeechRecognition nor webkitSpeechRecognition exist', () => {
  delete (window as any).SpeechRecognition;
  const { result } = renderHook(() => useSpeechRecognition());
  expect(result.current.isSupported).toBe(false);
});

test('start() sets isListening, onresult sets transcript and clears isListening', () => {
  const { result } = renderHook(() => useSpeechRecognition());
  act(() => result.current.start());
  expect(result.current.isListening).toBe(true);
  expect(instances).toHaveLength(1);
  expect(instances[0].lang).toBe('ar-SA');
  act(() => instances[0].onresult!({ results: [[{ transcript: 'أربعين' }]] }));
  expect(result.current.transcript).toBe('أربعين');
  expect(result.current.isListening).toBe(false);
});

test('strips a trailing period the recognizer appends to the transcript', () => {
  const { result } = renderHook(() => useSpeechRecognition());
  act(() => result.current.start());
  act(() => instances[0].onresult!({ results: [[{ transcript: 'أربعين.' }]] }));
  expect(result.current.transcript).toBe('أربعين');
});

test('onerror with not-allowed sets error and clears isListening', () => {
  const { result } = renderHook(() => useSpeechRecognition());
  act(() => result.current.start());
  act(() => instances[0].onerror!({ error: 'not-allowed' }));
  expect(result.current.error).toBe('not-allowed');
  expect(result.current.isListening).toBe(false);
});

test('onerror with no-speech maps to the no-speech error code', () => {
  const { result } = renderHook(() => useSpeechRecognition());
  act(() => result.current.start());
  act(() => instances[0].onerror!({ error: 'no-speech' }));
  expect(result.current.error).toBe('no-speech');
});

test('calling start() while already listening does not create a second instance', () => {
  const { result } = renderHook(() => useSpeechRecognition());
  act(() => result.current.start());
  act(() => result.current.start());
  expect(instances).toHaveLength(1);
});

test('stop() aborts the active recognition and clears isListening', () => {
  const { result } = renderHook(() => useSpeechRecognition());
  act(() => result.current.start());
  act(() => result.current.stop());
  expect(instances[0].abort).toHaveBeenCalled();
  expect(result.current.isListening).toBe(false);
});

// seen-voice-measure-fractions-task.md, phase 2: the recognizer's other readings of what was said. The first
// is not always the one that can be understood («57 ونص» may come second), so whoever reads a number tries
// them in order. `transcript` stays the first, for the search boxes and the name fields.
test('asks the recognizer for five readings', () => {
  const { result } = renderHook(() => useSpeechRecognition());
  act(() => result.current.start());
  expect((instances[0] as any).maxAlternatives).toBe(5);
});

test('alternatives are every reading in the recognizer\'s order, cleaned as the transcript is', () => {
  const { result } = renderHook(() => useSpeechRecognition());
  expect(result.current.alternatives).toEqual([]);
  act(() => result.current.start());
  act(() => instances[0].onresult!({ results: [[{ transcript: 'سبعة وخمسين ونس.' }, { transcript: '57 ونص،' }, { transcript: ' 57 ونص ' }, { transcript: '' }]] }));
  expect(result.current.transcript).toBe('سبعة وخمسين ونس');
  // The same reading twice is one reading; an empty one is none.
  expect(result.current.alternatives).toEqual(['سبعة وخمسين ونس', '57 ونص']);
});

test('a recognizer with one reading gives one alternative: the transcript', () => {
  const { result } = renderHook(() => useSpeechRecognition());
  act(() => result.current.start());
  act(() => instances[0].onresult!({ results: [[{ transcript: 'أربعين' }]] }));
  expect(result.current.alternatives).toEqual(['أربعين']);
});

test('reads the recognizer\'s own list, which is not an array', () => {
  const { result } = renderHook(() => useSpeechRecognition());
  act(() => result.current.start());
  const list = { 0: { transcript: 'كلام' }, 1: { transcript: '57 وربع' }, length: 2 };
  act(() => instances[0].onresult!({ results: { 0: list, length: 1 } }));
  expect(result.current.transcript).toBe('كلام');
  expect(result.current.alternatives).toEqual(['كلام', '57 وربع']);
});

test('a new start empties the readings of the one before', () => {
  const { result } = renderHook(() => useSpeechRecognition());
  act(() => result.current.start());
  act(() => instances[0].onresult!({ results: [[{ transcript: 'أربعين' }, { transcript: '40' }]] }));
  expect(result.current.alternatives).toHaveLength(2);
  act(() => result.current.start());
  expect(result.current.transcript).toBeNull();
  expect(result.current.alternatives).toEqual([]);
});
