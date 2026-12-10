import React from 'react';
import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import { formatMeasurement, unitLabelKey } from '../../../utils/measurementUnits';
import type { GuardWarning } from '../../../utils/measurementGuard';
import type { MeasureGuard } from './useMeasureGuard';
import { FixButtons, Reasons } from './GuardWindows';

/**
 * The voice wizard held on an unusual number (seen-measure-guard-task.md, phase 3): the number heard and
 * why it is unusual, its fix when there is one, «تأكيد» (as heard, then the next field) and «أعد».
 */
export function VoiceGuardHold({ guard, k, list, cm, onConfirm, onAgain, onFixed }: {
  guard: MeasureGuard; k: string; list: GuardWarning[]; cm: number;
  onConfirm: () => void; onAgain: () => void; onFixed: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div data-voice-guard={k} role="alert" className="space-y-2 rounded-xl border border-warning bg-[var(--seen-warning-bg)] p-3 text-start">
      <p className="m-0 flex items-center gap-1.5 font-bold text-content">
        <TriangleAlert size={18} aria-hidden="true" className="shrink-0 text-warning" />
        <span>{guard.labelOf(k)}: <bdi dir="ltr">{formatMeasurement(cm, guard.unit)}</bdi> {t(unitLabelKey(guard.unit))}</span>
      </p>
      <Reasons guard={guard} k={k} list={list} />
      <FixButtons guard={guard} k={k} list={list} after={onFixed} />
      <div className="flex gap-2">
        <button type="button" data-voice-confirm="" onClick={onConfirm}
          className="min-h-11 flex-1 rounded-xl bg-brand px-3 font-bold text-white hover:bg-brand/90">
          {t('measurements.guard.voice_confirm')}
        </button>
        <button type="button" data-voice-again="" onClick={onAgain}
          className="min-h-11 flex-1 rounded-xl border border-border bg-surface px-3 font-bold text-content hover:bg-surface-muted">
          {t('measurements.guard.voice_again')}
        </button>
      </div>
    </div>
  );
}
