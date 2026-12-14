import React from 'react';
import { useTranslation } from 'react-i18next';
import { Play } from 'lucide-react';
import { useHelpClipHost } from './helpClipContext';

/**
 * «▶ شاهد الشرح» in the head of a page (seen-help-clips-task.md, phase 1): on a phone and a tablet
 * (under 1024px), where there is no hover, it plays the page's clip from below. Only on a page
 * that has a clip, for someone who may see it.
 */
export function PageHelpButton() {
  const { t } = useTranslation();
  const host = useHelpClipHost();
  const id = host?.pageClip;
  if (!host || !id) return null;
  return (
    <button
      type="button"
      onClick={(e) => host.openNow(id, e.currentTarget, 'sheet')}
      className="lg:hidden inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-bold text-brand hover:bg-brand/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <Play size={14} aria-hidden="true" className="fill-current" />
      {t('help.clips.watch')}
    </button>
  );
}
