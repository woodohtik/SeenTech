import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getConsent, hasOptionalTools, onOpenConsentSettings, setConsent, type ConsentChoice } from '../../lib/consent';

type Lang = 'ar' | 'en' | 'ur';

// The Arabic lines are the founder's, word for word (the reference's section 6).
const TEXT: Record<Lang, {
  label: string; necessary: string; ok: string; details: string;
  optional: string; acceptAll: string; refuse: string; customise: string;
  analytics: string; marketing: string; save: string;
}> = {
  ar: {
    label: 'إشعار التخزين في المتصفح',
    necessary: 'نستخدم تخزيناً ضرورياً فقط لتشغيل الموقع: الدخول والإعدادات. لا نتتبّعك ولا نعرض إعلانات.',
    ok: 'تمام', details: 'التفاصيل',
    optional: 'نستخدم تخزيناً ضرورياً لتشغيل الموقع، ونطلب إذنك لأدوات القياس والتسويق.',
    acceptAll: 'قبول الكل', refuse: 'رفض غير الضروري', customise: 'تخصيص',
    analytics: 'قياس الأداء', marketing: 'تسويق', save: 'حفظ اختياري',
  },
  en: {
    label: 'Browser storage notice',
    necessary: 'We use necessary storage only, to run the site: sign-in and settings. We do not track you and we show no advertisements.',
    ok: 'OK', details: 'Details',
    optional: 'We use necessary storage to run the site, and ask your permission for measurement and marketing tools.',
    acceptAll: 'Accept all', refuse: 'Refuse the optional', customise: 'Customise',
    analytics: 'Performance measurement', marketing: 'Marketing', save: 'Save my choice',
  },
  ur: {
    label: 'براؤزر میں ذخیرے کی اطلاع',
    necessary: 'ہم سائٹ چلانے کے لیے صرف ضروری ذخیرہ استعمال کرتے ہیں: داخلہ اور ترتیبات۔ ہم آپ کو ٹریک نہیں کرتے اور اشتہار نہیں دکھاتے۔',
    ok: 'ٹھیک ہے', details: 'تفصیلات',
    optional: 'ہم سائٹ چلانے کے لیے ضروری ذخیرہ استعمال کرتے ہیں، اور پیمائش اور مارکیٹنگ کے ٹولز کے لیے آپ کی اجازت مانگتے ہیں۔',
    acceptAll: 'سب قبول کریں', refuse: 'غیر ضروری سے انکار', customise: 'اپنی مرضی سے',
    analytics: 'کارکردگی کی پیمائش', marketing: 'مارکیٹنگ', save: 'میرا انتخاب محفوظ کریں',
  },
};

const CONSENT_HEIGHT = '--seen-consent-h';
const NONE: ConsentChoice = { analytics: false, marketing: false };
const ALL: ConsentChoice = { analytics: true, marketing: true };
// Accept and refuse are one size, one colour and one weight: refusing is as easy as accepting.
const CHOICE = 'min-h-12 cursor-pointer rounded-xl border-2 border-border bg-surface px-4 text-sm font-black text-content';

/**
 * The storage notice under a public page (decision 17 of 7 December 2026). It is a
 * strip at the bottom that never blocks the page. With no optional tool it says so
 * and asks for nothing; with one, it asks, and every optional switch starts off.
 * It is not drawn inside the system for a signed-in shop: the caller decides where.
 */
export default function ConsentBanner() {
  const { i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' || i18n.language === 'ur' ? i18n.language : 'ar';
  const t = TEXT[lang];
  const [open, setOpen] = useState(() => getConsent() === null);
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState<ConsentChoice>(NONE);
  const customiseButton = useRef<HTMLButtonElement>(null);
  const strip = useRef<HTMLDivElement>(null);

  // The page keeps room under its content for the notice only while it shows, as tall as it is
  // (--seen-consent-h, seen-auth-page-polish-task.md): closed, or never shown, the room is 0.
  useEffect(() => {
    const root = document.documentElement;
    const el = strip.current;
    if (!open || !el) { root.style.setProperty(CONSENT_HEIGHT, '0px'); return; }
    const measure = () => root.style.setProperty(CONSENT_HEIGHT, `${Math.ceil(el.getBoundingClientRect().height)}px`);
    measure();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    watch?.observe(el);
    return () => { watch?.disconnect(); root.style.setProperty(CONSENT_HEIGHT, '0px'); };
  }, [open, custom]);

  useEffect(() => {
    const reopen = () => { setDraft(getConsent() ?? NONE); setCustom(false); setOpen(true); };
    // «إعدادات الكوكيز» in a footer that is not React's (the landing page's own HTML).
    const onClick = (e: MouseEvent) => { if ((e.target as Element | null)?.closest?.('[data-cookie-settings]')) reopen(); };
    document.addEventListener('click', onClick);
    const off = onOpenConsentSettings(reopen);
    return () => { document.removeEventListener('click', onClick); off(); };
  }, []);

  if (!open) return null;
  const choose = (choice: ConsentChoice) => { setConsent(choice); setOpen(false); setCustom(false); };
  const closePanel = () => { setCustom(false); customiseButton.current?.focus(); };

  return (
    <div ref={strip} role="region" aria-label={t.label} data-consent-banner="" dir={lang === 'en' ? 'ltr' : 'rtl'} lang={lang}
      onKeyDown={(e) => { if (e.key === 'Escape' && custom) { e.stopPropagation(); closePanel(); } }}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface p-3 shadow-lg print:hidden sm:p-4">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center">
        <p className="flex-1 text-sm font-bold leading-relaxed text-content">{hasOptionalTools() ? t.optional : t.necessary}</p>
        {hasOptionalTools() ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={CHOICE} onClick={() => choose(ALL)}>{t.acceptAll}</button>
            <button type="button" className={CHOICE} onClick={() => choose(NONE)}>{t.refuse}</button>
            <button type="button" ref={customiseButton} className={CHOICE} aria-expanded={custom} onClick={() => setCustom((v) => !v)}>{t.customise}</button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={CHOICE} onClick={() => choose(NONE)}>{t.ok}</button>
            <a href="/cookies" className="text-sm font-black text-brand underline">{t.details}</a>
          </div>
        )}
      </div>
      {custom && hasOptionalTools() && (
        <div className="mx-auto mt-3 flex max-w-3xl flex-wrap items-center gap-4 border-t border-border pt-3">
          {(['analytics', 'marketing'] as const).map((category) => (
            <label key={category} className="flex min-h-12 cursor-pointer items-center gap-2 text-sm font-bold text-content">
              <input type="checkbox" checked={draft[category]} onChange={(e) => setDraft((d) => ({ ...d, [category]: e.target.checked }))} className="h-5 w-5" />
              {t[category]}
            </label>
          ))}
          <button type="button" className={CHOICE} onClick={() => choose(draft)}>{t.save}</button>
          <a href="/cookies" className="text-sm font-black text-brand underline">{t.details}</a>
        </div>
      )}
    </div>
  );
}
