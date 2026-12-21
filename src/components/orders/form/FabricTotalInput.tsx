import { NumberField } from '../../ui/NumberField';

/**
 * The line's fabric total, editable: a NumberField (seen-order-speed-number-fields-task.md,
 * phase 3), which keeps its own text while typing ("10." is not rewritten under the cursor).
 * Cleared, nothing is committed.
 */
function FabricTotalInput({
  id, value, onCommit,
}: {
  id: string;
  /** Current total in the cloth's unit, or null when there is none yet. */
  value: number | null;
  onCommit: (value: number) => void;
}) {
  return (
    <NumberField
      id={id}
      kind="quantity"
      value={value}
      onValueChange={(n) => { if (n !== null && n >= 0) onCommit(n); }}
      className="w-28 h-12 bg-surface border border-border rounded-xl px-3 text-sm font-black text-content outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
    />
  );
}

export default FabricTotalInput;
