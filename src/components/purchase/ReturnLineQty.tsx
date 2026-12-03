import { useTranslation } from 'react-i18next';
import type { ReturnLine } from './returnLineQuantity';

/**
 * A line's quantity in the purchase-order window. On a return started from a
 * purchase order it can be changed, up to what the order bought
 * (seen-live-audit-round3-2026-12-03-task.md T2); otherwise it is shown.
 */
export function ReturnLineQty({ line, onChange }: { line: ReturnLine; onChange: (quantity: number) => void }) {
  const { t } = useTranslation();
  const unit = t(`inventory.unit_${line.unit}`, line.unit);
  if (line.maxQuantity == null) return <>{line.quantity} {unit}</>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <input
        type="number"
        inputMode="decimal"
        min={0.01}
        max={line.maxQuantity}
        step="any"
        value={line.quantity}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={t('procurement.return_quantity_of', { name: line.name, max: line.maxQuantity })}
        className="w-20 h-11 px-2 rounded-xl border border-border bg-surface text-content text-sm font-bold text-center"
      />
      <span>{unit}</span>
    </span>
  );
}
export { returnLinesFromOrder, withLineQuantity } from './returnLineQuantity';
