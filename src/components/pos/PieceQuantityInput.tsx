import React, { useRef } from 'react';
import { NumberField } from '../ui/NumberField';

/**
 * A cart line's piece count you can type (seen-merchant-trial-test-2026-11-26.md,
 * phase 3 item 7): ten buttons took ten taps of "+". Applied on Enter or when
 * the box loses focus; the stock check stays where it was (the POS).
 */
export function PieceQuantityInput({ value, onCommit, label }: { value: number; onCommit: (n: number) => void; label: string }) {
  // What is typed (a NumberField, seen-order-speed-number-fields-task.md phase 3); applied on Enter or leaving.
  const typed = useRef<number | null>(value);
  const commit = () => {
    const n = typed.current === null ? NaN : Math.floor(typed.current);
    typed.current = value;
    if (!Number.isFinite(n) || n < 1) return; // the field shows the old one again
    if (n !== value) onCommit(n);
  };

  return (
    <NumberField
      kind="integer"
      keepZero
      aria-label={label}
      value={value}
      onValueChange={(n) => { typed.current = n; }}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
      className="w-12 h-11 text-center font-bold text-content bg-transparent border-0 outline-none focus:ring-2 focus:ring-brand/30 rounded"
    />
  );
}
