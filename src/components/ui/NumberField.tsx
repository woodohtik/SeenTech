import React, { useEffect, useRef, useState } from 'react';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { cn, toLatinDigits } from '../../lib/utils';

/**
 * One number field for the app (seen-order-speed-number-fields-task.md, phase 3).
 *
 * - A text field with a number keyboard (`decimal`, or `numeric` for whole numbers): no arrows,
 *   and the mouse wheel changes nothing.
 * - The text stays as typed: cleared stays empty, `5` is 5 (not 05), `12.` waits for the rest.
 * - 0 or nothing, not typed: empty, with the placeholder (`0.00` for money, `0` otherwise);
 *   `keepZero` for a 0 that means something (0 = بلا حد).
 * - Arabic and Persian digits become Latin, `٫` and `,` become `.`; any other character is not written;
 *   a whole number drops what follows its decimal point.
 * - The focus selects the whole number, so typing replaces it (a quantity of 1, «المتبقي»).
 * - min, max and the decimals apply on leaving the field, not on each key.
 * - 16px on phones; `dir="ltr"`; `aria-invalid` like FormField.
 *
 * The form keeps its own value (0 or null): only what is shown changes.
 */
export type NumberKind = 'money' | 'quantity' | 'integer' | 'percent';

const DECIMALS: Record<NumberKind, number> = { money: 2, quantity: 3, integer: 0, percent: 2 };

/** What was typed, as written in the field: Latin digits and at most one `.` (none for whole numbers). */
export function cleanNumberText(raw: string, wholeOnly = false, negative = false): string {
  let latin = toLatinDigits(raw).replace(/[٫,]/g, '.');
  // A minus only where a field allows one (a stock delta), and only in front.
  const minus = negative && /^\s*[-−]/.test(latin);
  // A whole number: what comes after a decimal point is dropped (4.7 pieces is 4, not 47).
  if (wholeOnly && latin.includes('.')) latin = latin.slice(0, latin.indexOf('.'));
  let out = '';
  let dot = false;
  for (const ch of latin) {
    if (ch >= '0' && ch <= '9') out += ch;
    else if (ch === '.' && !dot && !wholeOnly) { out += ch; dot = true; }
  }
  return minus ? `-${out}` : out;
}

/** The number in a field's text; null for nothing (or a lone `.`). */
export function parseNumberText(text: string, negative = false): number | null {
  const clean = cleanNumberText(text, false, negative);
  if (clean === '' || clean === '.' || clean === '-' || clean === '-.') return null;
  const n = Number(clean.endsWith('.') ? clean.slice(0, -1) : clean);
  return Number.isFinite(n) ? n : null;
}

function shown(value: number | null | undefined, keepZero: boolean): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  if (value === 0 && !keepZero) return '';
  return String(value);
}

export interface NumberFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'inputMode' | 'min' | 'max' | 'defaultValue'> {
  value: number | null | undefined;
  onValueChange: (value: number | null) => void;
  kind?: NumberKind;
  min?: number;
  max?: number;
  /** Decimals kept on leaving the field (by kind: money 2, quantity 3, integer 0, percent 2). */
  decimals?: number;
  /** A 0 that means something stays written. */
  keepZero?: boolean;
  /** A minus may be typed in front (a stock delta). Off by default: a price or a quantity is never below 0. */
  negative?: boolean;
  invalid?: boolean;
}

export const NumberField = React.forwardRef<HTMLInputElement, NumberFieldProps>(function NumberField(
  { value, onValueChange, kind = 'money', min, max, decimals, keepZero = false, negative = false, invalid, placeholder, className, onFocus, onBlur, onMouseUp, ...rest },
  ref,
) {
  const places = decimals ?? DECIMALS[kind];
  const [text, setText] = useState(() => shown(value, keepZero));
  const focused = useRef(false);
  // Each leaving: once the parent has had its say, the field shows what it holds (a till quantity refusing 0 keeps its 3).
  const [left, setLeft] = useState(0);
  const justFocused = useRef(false);

  // A value set from outside (the «مدفوع» button, a reset): shown, unless it is what is being typed.
  useEffect(() => {
    if (focused.current && parseNumberText(text, negative) === (value ?? null)) return;
    if (focused.current && (value ?? 0) === 0 && parseNumberText(text, negative) === null) return;
    setText(shown(value, keepZero));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, keepZero, left]);

  const settle = (n: number | null): number | null => {
    if (n === null) return null;
    let v = n;
    if (min !== undefined && v < min) v = min;
    if (max !== undefined && v > max) v = max;
    const f = 10 ** places;
    return Math.round(v * f) / f;
  };

  return (
    <input
      ref={ref}
      {...rest}
      type="text"
      inputMode={kind === 'integer' ? 'numeric' : 'decimal'}
      dir="ltr"
      autoComplete="off"
      value={text}
      placeholder={placeholder ?? (kind === 'money' ? '0.00' : '0')}
      aria-invalid={invalid ? true : rest['aria-invalid']}
      className={cn(className, 'max-lg:text-base')}
      onChange={(e) => {
        const next = cleanNumberText(e.target.value, places === 0, negative);
        setText(next);
        onValueChange(parseNumberText(next, negative));
      }}
      onFocus={(e) => {
        focused.current = true;
        justFocused.current = true;
        e.currentTarget.select();
        onFocus?.(e);
      }}
      // The click that gave the focus would put the cursor back and undo the selection.
      onMouseUp={(e) => { if (justFocused.current) { e.preventDefault(); justFocused.current = false; } onMouseUp?.(e); }}
      onBlur={(e) => {
        focused.current = false;
        justFocused.current = false;
        const typed = parseNumberText(text, negative);
        const done = settle(typed);
        if (done !== typed) onValueChange(done);
        // Left empty: what the parent holds (a quantity keeps its number; a form's 0 shows empty).
        setText(shown(done ?? value, keepZero));
        setLeft((n) => n + 1);
        onBlur?.(e);
      }}
    />
  );
});

/**
 * The same field on a react-hook-form value: the form keeps a number (`emptyAs`, 0 by default,
 * when the field is cleared), the field shows it as above.
 */
export function NumberFieldControl<T extends FieldValues>({ control, name, emptyAs = 0, ...props }: Omit<NumberFieldProps, 'value' | 'onValueChange'> & {
  control: Control<T>;
  name: FieldPath<T>;
  emptyAs?: number | null;
  onValueChange?: (value: number | null) => void;
}) {
  const { onValueChange, ...fieldProps } = props as NumberFieldProps;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <NumberField
          {...fieldProps}
          ref={field.ref}
          name={field.name}
          value={field.value as number | null}
          invalid={fieldProps.invalid ?? !!fieldState.error}
          onValueChange={(n) => { const v = n ?? emptyAs; field.onChange(v); onValueChange?.(v); }}
          onBlur={(e) => { field.onBlur(); fieldProps.onBlur?.(e); }}
        />
      )}
    />
  );
}

export default NumberField;
