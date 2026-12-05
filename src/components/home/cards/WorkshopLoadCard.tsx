import React from 'react';
import { useTranslation } from 'react-i18next';
import { Scissors } from 'lucide-react';
import { HomeEmpty, HomeSection } from './HomeSection';
import { getStageLabel } from '../../../utils/orderStage';
import type { WorkflowStage } from '../../../types/expansion';

/** «حمل المشغل»: tailors by the work stages -- where the manager shares out the work. */
export function WorkshopLoadCard({ load, names, stages }: {
  load: { stageKeys: string[]; rows: Array<{ tailorId: string | null; counts: Record<string, number>; total: number }> };
  names: ReadonlyMap<string, string>;
  stages: ReadonlyArray<WorkflowStage>;
}) {
  const { t, i18n } = useTranslation();
  return (
    <HomeSection testId="home-workshop-load" title={t('home.workshop_load')} icon={<Scissors size={18} className="text-brand" aria-hidden="true" />}>
      {load.rows.length === 0 ? <HomeEmpty>{t('home.nothing_in_workshop')}</HomeEmpty> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{t('home.workshop_hint')}</caption>
            <thead>
              <tr className="text-content-muted">
                <th scope="col" className="text-start font-bold py-2 pe-3">{t('home.tailor')}</th>
                {load.stageKeys.map((k) => <th key={k} scope="col" className="font-bold py-2 px-2 whitespace-nowrap">{getStageLabel(k, stages, i18n.language, (key) => t(`common.status_${key}`, key))}</th>)}
                <th scope="col" className="font-bold py-2 ps-2">{t('home.total')}</th>
              </tr>
            </thead>
            <tbody>
              {load.rows.map((r) => (
                <tr key={r.tailorId ?? 'none'} className="border-t border-border">
                  <th scope="row" className="text-start font-bold text-content py-2 pe-3">{r.tailorId ? names.get(r.tailorId) ?? t('home.no_tailor') : t('home.no_tailor')}</th>
                  {load.stageKeys.map((k) => <td key={k} className="text-center tabular-nums py-2 px-2">{r.counts[k] || '—'}</td>)}
                  <td className="text-center font-black tabular-nums py-2 ps-2">{r.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </HomeSection>
  );
}
