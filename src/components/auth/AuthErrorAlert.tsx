import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SUPPORT_EMAIL, SUPPORT_WHATSAPP } from '../../constants/support';
import { openWhatsApp } from '../../utils/whatsapp';

export type AuthErrorHelp = { code: string; retry?: () => void };

/**
 * The sign-in page's error (moved out of Login.tsx as it was, seen-auth-page-polish-task.md).
 * seen-login-error-messages-task.md: for the errors the person cannot fix by typing something else, the
 * code, a way to try the same request again, and a way to reach support.
 */
export function AuthErrorAlert({ error, help, loading }: { error: string; help: AuthErrorHelp | null; loading: boolean }) {
  const { t } = useTranslation();

  const contactSupport = (code: string) => {
    const message = t('login.error_help.support_message', { code });
    if (SUPPORT_WHATSAPP) {
      openWhatsApp({ phone: SUPPORT_WHATSAPP, message, kind: 'internal' });
      return;
    }
    const subject = t('login.error_help.support_subject', { code });
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  };

  return (
    <div
      role="alert"
      aria-live="polite"
      style={{ ['--seen-rise' as string]: '-10px' }}
      className="seen-enter-rise bg-[var(--seen-danger-bg)] border border-danger/20 text-danger p-4 rounded-2xl flex items-start gap-3 text-sm font-bold"
    >
      <AlertCircle size={18} className="shrink-0 mt-0.5" />
      <div className="min-w-0 flex-1 space-y-3">
        <p className="leading-relaxed">{error}</p>
        {help && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {help.retry && (
              <button
                type="button"
                onClick={help.retry}
                disabled={loading}
                className="inline-flex min-h-11 items-center gap-2 rounded-[8px] bg-danger px-4 text-white transition-opacity disabled:opacity-60"
              >
                <RotateCcw size={16} aria-hidden="true" />
                {t('login.error_help.retry')}
              </button>
            )}
            <button
              type="button"
              onClick={() => contactSupport(help.code)}
              className="min-h-11 underline underline-offset-4"
            >
              {t('login.error_help.contact_support')}
            </button>
            <span className="ms-auto text-sm font-medium text-content-muted">
              {t('login.error_help.code', { code: help.code })}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
