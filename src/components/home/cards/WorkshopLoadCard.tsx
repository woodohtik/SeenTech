import React from 'react';
import { useTranslation } from 'react-i18next';
import { Scissors } from 'lucide-react';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingTable } from '../../readings/ReadingTable';
import { ReadingEmpty } from '../../readings/ReadingEmpty';
import { getStageLabel } from '../../../utils/orderStage';
import type { WorkflowStage } from '../../../types/expansion';

/**
 * «حمل المشغل»: tailors by the work stages -- where the manager shares out
 * the work. A table as wide as the page (a column a stage); under 640 each
 * tailor is a block of «stage: count», not a table to scroll sideways.
 */
export function WorkshopLoadCard({ load, names, stages }: {
  load: { stageKeys: string[]; rows: Array<{ tailorId: string | null; counts: Record<string, number>; total: number }> };
  names: ReadonlyMap<string, string>;
  stages: ReadonlyArray<WorkflowStage>;
}) {
  const { t, i18n } = useTranslation();
  const name = (id: string | null) => (id ? names.get(id) ?? t('home.no_tailor') : t('home.no_tailor'));
  return (
    <ReadingCard testId="home-workshop-load" title={t('home.workshop_load')} hint={t('home.workshop_hint')} icon={<Scissors aria-hidden="true" />} className="main-900:col-span-2">
      {load.rows.length === 0 ? <ReadingEmpty>{t('home.nothing_in_workshop')}</ReadingEmpty> : (
        <ReadingTable caption={t('home.workshop_hint')}
          columns={[
            { key: 'tailor', label: t('home.tailor') },
            ...load.stageKeys.map((k) => ({ key: k, label: getStageLabel(k, stages, i18n.language, (key) => t(`common.status_${key}`, key)), numeric: true })),
            { key: '__total', label: t('home.total'), numeric: true },
          ]}
          rows={load.rows.map((r) => ({
            key: r.tailorId ?? 'none',
            cells: { tailor: name(r.tailorId), ...Object.fromEntries(load.stageKeys.map((k) => [k, r.counts[k] || '—'])), __total: <span className="font-black">{r.total}</span> },
          }))} />
      )}
    </ReadingCard>
  );
}
