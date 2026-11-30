import { useState } from 'react';

/**
 * The line's fabric total, editable. Keeps its own text while focused so a
 * half-typed decimal ("10.") is not rewritten under the cursor.
 */
function FabricTotalInput({
  id, value, onCommit,
}: {
  id: string;
  /** Current total in the cloth's unit, or null when there is none yet. */
  value: number | null;
  onCommit: (value: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      id={id}
      type="number"
      min="0"
      step="any"
      inputMode="decimal"
      value={text ?? (value === null ? '' : String(value))}
      onFocus={() => setText(value === null ? '' : String(value))}
      onChange={(e) => {
        setText(e.target.value);
        const parsed = parseFloat(e.target.value);
        if (Number.isFinite(parsed) && parsed >= 0) onCommit(parsed);
      }}
      onBlur={() => setText(null)}
      className="w-24 min-h-0 h-9 bg-surface border border-border rounded-lg px-2 text-sm font-black text-content outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
    />
  );
}

export default FabricTotalInput;
