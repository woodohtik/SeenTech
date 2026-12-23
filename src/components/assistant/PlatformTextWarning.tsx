import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import { soundsFormal } from './salemTone';

/**
 * Above the platform's text in the super admin's assistant settings (seen-assistant-salem-chat-task.md,
 * item 21): a text the super admin wrote themselves is kept by the migration; when it is in formal
 * Arabic, this says so and offers the new default (saved only with «حفظ»).
 */
export function PlatformTextWarning({ text, onUpdate }: { text: string; onUpdate: () => void }) {
  const { t } = useTranslation();
  if (!soundsFormal(text)) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl bg-[var(--seen-warning-bg)] px-4 py-3 text-sm font-semibold text-content">
      <AlertTriangle size={18} className="shrink-0 text-warning" aria-hidden="true" />
      <span className="flex-1 min-w-0">{t('saas.assistant_settings.prompt_formal_warning')}</span>
      <button type="button" onClick={onUpdate} className="min-h-10 rounded-lg px-3 font-black text-brand hover:bg-surface">
        {t('saas.assistant_settings.prompt_formal_update')}
      </button>
    </div>
  );
}
