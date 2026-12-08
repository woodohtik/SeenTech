import React from 'react';
import { useTranslation } from 'react-i18next';
import type { BusinessLang } from '../../constants/businessInfo';
import { businessHeading, businessLines, COOKIE_SETTINGS_LABEL, LEGAL_LINKS } from '../../constants/businessLines';
import { openConsentSettings } from '../../lib/consent';
import { openWhatsApp } from '../../utils/whatsapp';

/**
 * Who is behind Seen, under a public page (seen-trust-compliance-task.md,
 * phase 1): the legal name, the unified number, the address and how to reach
 * support, then the four policies and «إعدادات الكوكيز». A detail that is not
 * known has no line.
 *
 * `compact` (the two sign-in pages; seen-home-order-login-polish-task.md, phase 6,
 * decision 5): one line of links only -- the privacy policy, the terms and
 * «إعدادات الكوكيز». The business's details stay on the landing page and under
 * the policies themselves.
 */
const COMPACT_LINKS = ['/privacy', '/terms'];
const POLICIES_NAME = { ar: 'السياسات', en: 'Policies', ur: 'پالیسیاں' } as const;
// Tall enough to press on a phone, and never under the layout guard's 24px.
const HIT = 'inline-flex min-h-11 items-center underline';

export default function BusinessFooter({ className = '', newTab = false, compact = false }: { className?: string; newTab?: boolean; compact?: boolean }) {
  const { i18n } = useTranslation();
  const lang: BusinessLang = i18n.language === 'en' || i18n.language === 'ur' ? i18n.language : 'ar';
  const target = newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {};

  if (compact) {
    const dot = <span aria-hidden="true" className="text-content-muted">·</span>;
    return (
      <nav data-policy-links="" aria-label={POLICIES_NAME[lang]} dir={lang === 'en' ? 'ltr' : 'rtl'} lang={lang}
        className={`mx-auto flex w-full max-w-3xl flex-wrap items-center justify-center gap-x-2 px-4 py-2 text-sm font-bold print:hidden ${className}`}>
        {LEGAL_LINKS[lang].filter((l) => COMPACT_LINKS.includes(l.href)).map((l) => (
          <React.Fragment key={l.href}><a href={l.href} className={`${HIT} text-brand`} {...target}>{l.label}</a>{dot}</React.Fragment>
        ))}
        <button type="button" onClick={openConsentSettings} className={`${HIT} cursor-pointer text-brand`}>{COOKIE_SETTINGS_LABEL[lang]}</button>
      </nav>
    );
  }

  return (
    <footer data-business-footer="" dir={lang === 'en' ? 'ltr' : 'rtl'} lang={lang}
      className={`mx-auto w-full max-w-3xl space-y-3 px-4 py-6 text-center text-sm leading-relaxed text-content-muted print:hidden ${className}`}>
      <p className="font-black text-content">{businessHeading(lang)}</p>
      <ul className="space-y-1">
        {businessLines(lang).map((line) => (
          <li key={line.key}>
            <span className="font-bold">{line.label}: </span>
            {line.whatsapp
              ? <button type="button" dir="ltr" className={`${HIT} cursor-pointer`} onClick={() => { openWhatsApp({ phone: line.value, message: '', kind: 'internal' }); }}>{line.value}</button>
              : line.href
              ? <a href={line.href} className={HIT} dir={line.ltr ? 'ltr' : undefined} {...(line.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{line.value}</a>
              : <span dir={line.ltr ? 'ltr' : undefined}>{line.value}</span>}
          </li>
        ))}
      </ul>
      <nav aria-label={POLICIES_NAME[lang]} className="flex flex-wrap items-center justify-center gap-x-4 font-bold">
        {LEGAL_LINKS[lang].map((l) => <a key={l.href} href={l.href} className={`${HIT} text-brand`} {...target}>{l.label}</a>)}
        <button type="button" onClick={openConsentSettings} className={`${HIT} cursor-pointer text-brand`}>{COOKIE_SETTINGS_LABEL[lang]}</button>
      </nav>
    </footer>
  );
}
