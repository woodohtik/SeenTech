import React from 'react';
import { useTranslation } from 'react-i18next';
import { Play } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useHelpClipSettings } from './helpClipContext';

/**
 * «فيديوهات الشرح عند التمرير» in «تفضيلاتي», beside «إعادة الجولة» (seen-help-clips-task.md, phase 1):
 * the clips on hover on or off, and «إعادة إظهار الكل» for the watched and the turned-off ones.
 */
export function HelpClipsPrefsItem() {
  const { t } = useTranslation();
  const settings = useHelpClipSettings();
  if (!settings) return null;
  const { enabled, setEnabled, resetAll } = settings;
  return (
    <div className="flex items-center gap-3 px-3 py-2.5 text-sm">
      <Play size={18} aria-hidden="true" className="shrink-0 text-brand" />
      <div className="flex min-w-0 flex-1 flex-col items-start">
        <span id="help-clips-pref" className="font-bold text-content">{t('help.clips.pref_title')}</span>
        <button type="button" onClick={resetAll} className="min-h-6 text-sm text-content-muted underline-offset-2 hover:text-brand hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
          {t('help.clips.reset_all')}
        </button>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-labelledby="help-clips-pref"
        onClick={() => setEnabled(!enabled)}
        className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2', enabled ? 'bg-brand' : 'bg-border')}
      >
        <span className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow transition-[inset-inline-start] motion-reduce:transition-none', enabled ? 'start-[22px]' : 'start-0.5')} />
      </button>
    </div>
  );
}
