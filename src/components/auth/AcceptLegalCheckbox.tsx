import React from 'react';
import { useTranslation } from 'react-i18next';

/** «أوافق على شروط الاستخدام وسياسة الخصوصية», required before an account is made -- the shop owner's and the partner's (moved out of Login.tsx). */
export function AcceptLegalCheckbox({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <label className="flex items-start gap-3 text-sm font-bold text-content mt-2 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 w-5 h-5 shrink-0 accent-brand"
        required
      />
      <span>
        {t('login.accept_terms_prefix')}{' '}
        <a href="/terms" target="_blank" rel="noopener noreferrer" className="inline-block py-1.5 text-brand underline">{t('login.terms_link')}</a>
        {' '}{t('login.accept_terms_and')}{' '}
        <a href="/privacy" target="_blank" rel="noopener noreferrer" className="inline-block py-1.5 text-brand underline">{t('login.privacy_link')}</a>
      </span>
    </label>
  );
}
