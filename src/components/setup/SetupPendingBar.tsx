import React from 'react';
import { Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';

/**
 * «Setup bar» from Figma (seen-trial-skip-setup-task.md, phase 4):
 * - `trial` (blue): over every page after the shop's first order while its setup is unfinished;
 *   «أكمل الآن» opens the setup. No close button: it goes once the setup is finished.
 * - `required` (orange): over the setup screen a subscribed shop must finish.
 * Without `onAct` (a manager: the owner finishes the setup) there is no button, and a line says so.
 * On the phone the button takes the whole width under the words.
 */
export default function SetupPendingBar({ kind, onAct, steps = 3 }: { kind: 'trial' | 'required'; onAct?: () => void; steps?: number }) {
  const { t } = useTranslation();
  const trial = kind === 'trial';
  const title = trial ? t('setup_pending.title') : t('setup_pending.required_title');
  const titleId = `setup-pending-${kind}`;
  return (
    <section
      role="region"
      aria-labelledby={titleId}
      data-setup-pending={kind}
      className={cn(
        'shrink-0 mx-4 mt-3 sm:mx-8 rounded-2xl border p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3',
        trial ? 'bg-brand/5 border-brand/20' : 'bg-[var(--seen-warning-bg)] border-warning/25',
      )}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <span className={cn('w-9 h-9 shrink-0 rounded-xl bg-surface border flex items-center justify-center', trial ? 'text-brand border-brand/15' : 'text-warning border-warning/20')} aria-hidden="true">
          <Store size={18} />
        </span>
        <div className="min-w-0">
          <h2 id={titleId} className="text-sm sm:text-base font-black text-content">{title}</h2>
          <p className="text-sm text-content-muted mt-0.5">
            {trial ? t('setup_pending.desc', { count: steps, n: steps }) : t('setup_pending.required_desc')}
          </p>
          {trial && !onAct && <p className="text-sm font-bold text-content-muted mt-0.5">{t('setup_pending.owner_finishes')}</p>}
        </div>
      </div>
      {onAct && (
        <button
          type="button"
          onClick={onAct}
          className={cn(
            'w-full sm:w-auto shrink-0 min-h-11 px-5 rounded-xl text-sm font-black text-white transition-colors',
            trial ? 'bg-brand hover:bg-brand/90' : 'bg-warning hover:bg-warning/90',
          )}
        >
          {trial ? t('setup_pending.act') : t('setup_pending.required_act')}
        </button>
      )}
    </section>
  );
}
