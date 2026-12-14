import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';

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
export function AcceptLegalCheckbox({ checked, onChange, variant = 'shop', shakeKey = 0 }: {
  checked: boolean; onChange: (checked: boolean) => void; variant?: 'shop' | 'partner';
  /** Each new number shakes it once: the account was asked for without it (seen-auth-page-polish-task.md). */
  shakeKey?: number;
}) {
  const { t } = useTranslation();
  const sentence = t(variant === 'partner' ? 'login.accept_legal_partner' : 'login.accept_legal_shop');
  // A new shakeKey runs the shake again on the same label.
  const labelRef = React.useRef<HTMLLabelElement>(null);
  React.useEffect(() => {
    const label = labelRef.current;
    if (!shakeKey || !label) return;
    label.classList.remove('seen-shake');
    void label.offsetWidth;
    label.classList.add('seen-shake');
  }, [shakeKey]);
  return (
    <label ref={labelRef} className={cn("group/legal flex items-start gap-3 text-sm font-bold text-content mt-2 cursor-pointer", shakeKey > 0 && "seen-shake")}>
      {/* The box is drawn; the real checkbox lies invisible exactly over it, so the keyboard (space), a screen
          reader and a pointer all still reach it. */}
      <span className="relative mt-0.5 size-[22px] shrink-0">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0"
          required
        />
        <span data-legal-box="" aria-hidden="true"
          className="grid size-full place-items-center rounded-[7px] border-[1.5px] border-content-muted/50 bg-surface transition-[background-color,border-color,transform,box-shadow] duration-200 group-hover/legal:border-brand peer-checked:scale-105 peer-checked:border-brand peer-checked:bg-brand peer-focus-visible:ring-4 peer-focus-visible:ring-brand/20 motion-reduce:transition-none motion-reduce:peer-checked:scale-100">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
        </span>
      </span>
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
