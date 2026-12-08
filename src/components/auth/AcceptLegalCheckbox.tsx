import React from 'react';
import { useTranslation } from 'react-i18next';

// Where each named document opens. «شروط برنامج الإحالة» is clause 8 of the terms.
const LINKS = {
  terms: { href: '/terms', key: 'login.terms_link' },
  privacy: { href: '/privacy', key: 'login.privacy_link' },
  refund: { href: '/refund', key: 'login.refund_link' },
  referral: { href: '/terms#s-8', key: 'login.referral_terms_link' },
} as const;

/**
 * The agreement asked for before an account is made, in the founder's words of
 * 7 December 2026 (the final texts' section 6): the shop owner's
 * «أوافق على شروط الاستخدام، واطّلعت على سياسة الخصوصية وسياسة الاسترجاع», and the
 * partner's, which names the referral programme's terms. It is never ticked
 * beforehand, and each document opens in a new tab so what was typed stays.
 */
export function AcceptLegalCheckbox({ checked, onChange, variant = 'shop' }: { checked: boolean; onChange: (checked: boolean) => void; variant?: 'shop' | 'partner' }) {
  const { t } = useTranslation();
  const sentence = t(variant === 'partner' ? 'login.accept_legal_partner' : 'login.accept_legal_shop');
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
        {sentence.split(/(\{[a-z]+\})/).map((part, i) => {
          const link = LINKS[part.slice(1, -1) as keyof typeof LINKS];
          return part.startsWith('{') && link
            ? <a key={i} href={link.href} target="_blank" rel="noopener noreferrer" className="inline-block py-1.5 text-brand underline">{t(link.key)}</a>
            : <React.Fragment key={i}>{part}</React.Fragment>;
        })}
      </span>
    </label>
  );
}
