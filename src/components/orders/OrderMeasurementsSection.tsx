import { formatMeasurement, unitLabelKey } from '../../utils/measurementUnits';
import { measurementRows } from '../../constants/measurementFields';
import { Ruler } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { Order } from '../../types';
import type { VerticalCapabilities } from '../../types/expansion';
import type { MeasurementUnit } from '../../utils/measurementUnits';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Orders.tsx. */
interface OrderMeasurementsSectionProps {
  t: TFunction<"translation", undefined>;
  orderMeasurements: (order: Order) => any;
  order: Order;
  capabilities: VerticalCapabilities;
  measurementUnit: MeasurementUnit;
}

export default function OrderMeasurementsSection({ t, orderMeasurements, order, capabilities, measurementUnit }: OrderMeasurementsSectionProps) {
  return (
    <section className="space-y-4">
      <h3 className="text-sm font-black text-content-muted uppercase flex items-center gap-2">
        <Ruler size={14} />
        {t('orders.customer_measurements')}
      </h3>
      <div className="bg-brand/5 p-6 rounded-3xl border border-brand/10">
        <div className="grid grid-cols-3 gap-4">
          {measurementRows(orderMeasurements(order), false, (capabilities.body_measurements === 'womens' ? 'womens' : 'thobe')).map((row) => ({ label: row.label ?? t(row.labelKey), value: row.value, note: row.note })).map((m, i) => {
            const displayValue = typeof m.value === 'number' ? formatMeasurement(m.value, measurementUnit) : m.value;
            return (
              <div key={i} className="text-center">
                <span className="block text-sm text-content-muted font-bold mb-1">{m.label}</span>
                <span className="text-lg font-black text-brand"><bdi dir="ltr" className="tabular-nums">{displayValue || '-'}</bdi> <span className="text-sm text-content-muted font-bold">{t(unitLabelKey(measurementUnit))}</span></span>
                {m.note && <span className="block mt-0.5 text-sm text-content-muted break-words">{m.note}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
