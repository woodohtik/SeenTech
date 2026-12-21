import { useCallback, useRef, useState } from 'react';

/** What a field's value says about itself: why it is wrong (if it is), and whether it earns the tick. */
export type FieldCheck = { error?: string; valid?: boolean };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const looksLikeEmail = (value: string) => EMAIL.test(value.trim());
/** Two words at least: a full name. One word is not wrong -- it just gets no tick. */
export const looksLikeFullName = (value: string) => value.trim().split(/\s+/).filter(Boolean).length >= 2;

/**
 * The sign-in and sign-up fields' own checks (seen-auth-page-polish-task.md). A field says why it is wrong
 * once it has been left, or once the form was sent -- never while it is being typed. Sending with a wrong
 * field shakes every wrong one, puts the focus on the first, and sends nothing. The checks only decide
 * whether to call the form's own sign-in or sign-up; they change nothing inside them.
 */
export function useAuthFieldChecks() {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [shakes, setShakes] = useState<Record<string, number>>({});
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const touch = useCallback((name: string) => setTouched((t) => (t[name] ? t : { ...t, [name]: true })), []);
  const shake = useCallback((name: string) => setShakes((s) => ({ ...s, [name]: (s[name] ?? 0) + 1 })), []);
  const reset = useCallback(() => { setTouched({}); setSubmitted(false); }, []);

  /** The props a field takes: its look, its tick, its shake, why it is wrong when it may say so. */
  const field = (name: string, check: FieldCheck) => ({
    appearance: 'auth' as const,
    ref: (el: HTMLInputElement | null) => { inputs.current[name] = el; },
    onBlur: () => touch(name),
    error: touched[name] || submitted ? check.error : undefined,
    valid: !check.error && !!check.valid,
    shakeKey: shakes[name] ?? 0,
  });

  /** Sending: true when a field is wrong (each wrong one shakes, the first takes the focus) -- stop there. */
  const blocks = (checks: ReadonlyArray<readonly [string, FieldCheck]>) => {
    const wrong = checks.filter(([, check]) => check.error);
    if (wrong.length === 0) return false;
    setSubmitted(true);
    setShakes((s) => {
      const next = { ...s };
      for (const [name] of wrong) next[name] = (next[name] ?? 0) + 1;
      return next;
    });
    inputs.current[wrong[0][0]]?.focus();
    return true;
  };

  return { field, touch, shake, shakes, reset, blocks };
}
