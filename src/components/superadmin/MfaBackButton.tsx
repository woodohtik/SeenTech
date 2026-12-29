import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { endActingSession } from '../../lib/actingSession';
import { supabase } from '../../lib/supabase/client';
import { isRtlLang } from '../../lib/direction';

/**
 * «رجوع» on the platform's two-step pages -- the code's (TwoFactorChallenge) and the required setup's
 * (MfaRequired) -- seen-admin-mfa-back-task.md. Back to the sign-in page, and it ends the half-done
 * sign-in first: with the session still there, /login would send it to /admin/dashboard and the code's
 * page again. On this device only (scope 'local'): the account's other devices stay signed in.
 *
 * It opens no page of the console: the session is gone before the page changes, and a sign-out that
 * fails (signOut returns its error, offline for one) does not move at all -- it says so, and can be tried
 * again. The page is replaced, so the browser's back does not return to the code's page.
 */
export function MfaBackButton({ disabled = false }: { disabled?: boolean }) {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const Arrow = isRtlLang(i18n.language) ? ArrowRight : ArrowLeft;

  const goBack = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    let ok = false;
    try {
      // S-35 (audit 2026-11-22): the PIN session ends with the sign-in, on the server too.
      await endActingSession();
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      ok = !error;
    } catch {
      ok = false;
    }
    if (ok) {
      window.location.replace('/login');
      return;
    }
    setFailed(true);
    setBusy(false);
  };

  return (
    <div className="absolute top-3 start-3 sm:top-4 sm:start-4 z-10 flex flex-col items-start gap-1.5 max-w-[calc(100%-1.5rem)]">
      <button
        type="button"
        onClick={goBack}
        disabled={disabled || busy}
        aria-busy={busy}
        aria-label={t('saas.mfa_back_label')}
        data-mfa-back=""
        className="min-h-11 inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 text-[15px] font-bold text-content hover:bg-surface-muted disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
      >
        {busy
          ? <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          : <Arrow size={18} strokeWidth={2.2} aria-hidden="true" data-mfa-back-arrow={isRtlLang(i18n.language) ? 'right' : 'left'} />}
        <span>{t('saas.mfa_back')}</span>
      </button>
      {failed && (
        <p role="alert" className="rounded-lg bg-danger/10 px-3 py-1.5 text-sm font-bold text-danger">
          {t('saas.mfa_back_failed')}
        </p>
      )}
    </div>
  );
}
