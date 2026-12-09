import { useCallback, useEffect, useRef, useState } from 'react';

export type SpeechRecognitionErrorCode = 'no-speech' | 'not-allowed' | 'network' | 'other';

export interface UseSpeechRecognitionResult {
  isSupported: boolean;
  isListening: boolean;
  transcript: string | null;
  /**
   * Every reading the recognizer gave of what was said, the likeliest first (so `alternatives[0]` is
   * `transcript`), cleaned the same way, without repeats. Empty until a result. For whoever must
   * understand the words and not only show them: a number said as «سبعة وخمسين ونص» may be written
   * right in the second reading and wrong in the first (seen-voice-measure-fractions-task.md).
   */
  alternatives: string[];
  error: SpeechRecognitionErrorCode | null;
  start: () => void;
  stop: () => void;
}

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
}

type RecognitionCtor = new () => RecognitionLike;

function getRecognitionCtor(): RecognitionCtor | null {
  const w = window as any;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as RecognitionCtor | null;
}

/**
 * Plain, hook-free support check -- safe to call anywhere (including
 * conditionally, inside JSX, or in a loop) since it does not create any
 * React state or instantiate a SpeechRecognition instance. Use this instead
 * of `useSpeechRecognition().isSupported` whenever only the boolean is
 * needed, so callers don't have to respect the rules of hooks just to read
 * a `typeof window` check.
 */
export function isSpeechRecognitionSupported(): boolean {
  return !!getRecognitionCtor();
}

/** How many readings of one utterance to ask the recognizer for. */
const MAX_ALTERNATIVES = 5;

/**
 * The recognizer sometimes appends closing punctuation that was never spoken (e.g. "أربعين." for
 * "أربعين") -- strip it so callers parsing or matching the words don't see a trailing character
 * they didn't ask for.
 */
const clean = (raw: unknown): string => (typeof raw === 'string' ? raw : '').replace(/[.؟!،؛]+$/, '').trim();

function mapErrorCode(native: string): SpeechRecognitionErrorCode {
  switch (native) {
    case 'not-allowed':
      return 'not-allowed';
    case 'no-speech':
      return 'no-speech';
    case 'network':
      return 'network';
    default:
      return 'other';
  }
}

export function useSpeechRecognition(lang: string = 'ar-SA'): UseSpeechRecognitionResult {
  const [isSupported] = useState(() => !!getRecognitionCtor());
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [alternatives, setAlternatives] = useState<string[]>([]);
  const [error, setError] = useState<SpeechRecognitionErrorCode | null>(null);

  // Ref mirrors isListening so a double-tap within the same tick is ignored.
  const listeningRef = useRef(false);
  const instanceRef = useRef<RecognitionLike | null>(null);

  const start = useCallback(() => {
    if (listeningRef.current) return;
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;

    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = false;
    rec.interimResults = false;
    rec.maxAlternatives = MAX_ALTERNATIVES;

    rec.onresult = (e: any) => {
      // The recognizer's list of readings is array-like, not an array.
      const readings = Array.from(e.results[0] as ArrayLike<{ transcript?: unknown }>, (r) => clean(r?.transcript));
      setTranscript(readings[0] ?? '');
      setAlternatives([...new Set(readings.filter((r) => r.length > 0))]);
      listeningRef.current = false;
      setIsListening(false);
    };
    rec.onerror = (e: any) => {
      setError(mapErrorCode(e.error));
      listeningRef.current = false;
      setIsListening(false);
    };
    rec.onend = () => {
      // Recognition can end with neither a result nor an error.
      listeningRef.current = false;
      setIsListening(false);
    };

    instanceRef.current = rec;
    listeningRef.current = true;
    setTranscript(null);
    setAlternatives([]);
    setError(null);
    setIsListening(true);
    rec.start();
  }, [lang]);

  const stop = useCallback(() => {
    instanceRef.current?.abort();
    instanceRef.current = null;
    listeningRef.current = false;
    setIsListening(false);
  }, []);

  useEffect(() => {
    return () => {
      instanceRef.current?.abort();
      instanceRef.current = null;
    };
  }, []);

  return { isSupported, isListening, transcript, alternatives, error, start, stop };
}
