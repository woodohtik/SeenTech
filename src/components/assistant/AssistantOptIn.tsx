import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogFrame } from '../ui/DialogFrame';
import { fetchAssistantStatus, setAssistantOptIn, type AssistantStatus } from './useAssistantStatus';

type Lang = 'ar' | 'en' | 'ur';
// The Arabic notice is the founder's, word for word (the final texts' section 6).
export const ASSISTANT_OPT_IN_TEXT: Record<Lang, {
  title: string; notice: (provider: string) => string; enable: string; notNow: string; failed: string;
  ownerOnly: string; close: string; settingTitle: string; on: string; off: string; turnOff: string; turnOn: string; unavailable: string;
}> = {
  ar: {
    title: 'المساعد الذكي',
    notice: (p) => `المساعد الذكي يرسل سؤالك وما يلزم من بيانات محلك إلى ${p} في الولايات المتحدة، خارج المملكة، للإجابة. الإجابات آلية وقد تخطئ. تقدر توقفه في أي وقت من الإعدادات.`,
    enable: 'تفعيل', notNow: 'ليس الآن', failed: 'تعذّر الحفظ. حاول مرة أخرى.',
    ownerOnly: 'المساعد الذكي مقفل. يفعّله صاحب المحل.', close: 'إغلاق',
    settingTitle: 'المساعد الذكي', on: 'مفعّل لهذا المحل.', off: 'مقفل لهذا المحل.', turnOff: 'إيقاف المساعد', turnOn: 'تفعيل المساعد',
    unavailable: 'المساعد الذكي غير متاح الآن.',
  },
  en: {
    title: 'The smart assistant',
    notice: (p) => `The smart assistant sends your question, and what is needed of your shop's data, to ${p} in the United States, outside the Kingdom, to answer it. The answers are automatic and may be wrong. You can turn it off at any time from the settings.`,
    enable: 'Turn on', notNow: 'Not now', failed: 'It could not be saved. Try again.',
    ownerOnly: 'The smart assistant is locked. The shop owner turns it on.', close: 'Close',
    settingTitle: 'The smart assistant', on: 'On for this shop.', off: 'Locked for this shop.', turnOff: 'Turn the assistant off', turnOn: 'Turn the assistant on',
    unavailable: 'The smart assistant is not available now.',
  },
  ur: {
    title: 'اسمارٹ اسسٹنٹ',
    notice: (p) => `اسمارٹ اسسٹنٹ جواب دینے کے لیے آپ کا سوال اور آپ کی دکان کا ضروری ڈیٹا ${p} کو بھیجتا ہے، جو ریاستہائے متحدہ میں ہے، مملکت سے باہر۔ جوابات خودکار ہیں اور غلط ہو سکتے ہیں۔ آپ اسے کسی بھی وقت ترتیبات سے بند کر سکتے ہیں۔`,
    enable: 'چالو کریں', notNow: 'ابھی نہیں', failed: 'محفوظ نہیں ہو سکا۔ دوبارہ کوشش کریں۔',
    ownerOnly: 'اسمارٹ اسسٹنٹ مقفل ہے۔ اسے دکان کا مالک چالو کرتا ہے۔', close: 'بند کریں',
    settingTitle: 'اسمارٹ اسسٹنٹ', on: 'اس دکان کے لیے چالو ہے۔', off: 'اس دکان کے لیے مقفل ہے۔', turnOff: 'اسسٹنٹ بند کریں', turnOn: 'اسسٹنٹ چالو کریں',
    unavailable: 'اسمارٹ اسسٹنٹ ابھی دستیاب نہیں۔',
  },
};

const useText = () => {
  const { i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' || i18n.language === 'ur' ? i18n.language : 'ar';
  return { t: ASSISTANT_OPT_IN_TEXT[lang], dir: (lang === 'en' ? 'ltr' : 'rtl') as 'ltr' | 'rtl' };
};

const PRIMARY = 'min-h-12 flex-1 cursor-pointer rounded-xl bg-brand px-4 text-sm font-black text-white disabled:opacity-50';
const SECONDARY = 'min-h-12 flex-1 cursor-pointer rounded-xl border-2 border-border bg-surface px-4 text-sm font-black text-content';

/**
 * What the assistant's button opens while the shop's owner has not turned it on
 * (decision 15 of 7 December 2026): the owner reads where the questions go and
 * chooses; anyone else is told it is the owner's to turn on. Nothing is sent to
 * a provider before «تفعيل» -- the server refuses it too.
 */
export function AssistantOptInNotice({ status, onClose, onEnabled }: {
  status: Pick<AssistantStatus, 'canOptIn' | 'provider'>; onClose: () => void; onEnabled: () => void;
}) {
  const { t, dir } = useText();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const canChoose = status.canOptIn && !!status.provider;

  const enable = async () => {
    setBusy(true);
    setFailed(false);
    const ok = await setAssistantOptIn(true);
    setBusy(false);
    if (ok) onEnabled(); else setFailed(true);
  };

  return (
    <DialogFrame onClose={onClose} labelledBy="assistant-opt-in-title" dir={dir}
      overlayClassName="flex items-end justify-center p-4 sm:items-center"
      panelClassName="w-full max-w-md space-y-4 rounded-3xl border border-border bg-surface p-6 shadow-2xl">
      <h2 id="assistant-opt-in-title" className="text-lg font-black text-content">{t.title}</h2>
      <p data-assistant-opt-in="" className="text-sm font-bold leading-relaxed text-content">
        {canChoose ? t.notice(status.provider!) : status.canOptIn ? t.unavailable : t.ownerOnly}
      </p>
      {failed && <p role="alert" className="text-sm font-black text-danger">{t.failed}</p>}
      <div className="flex flex-wrap gap-3">
        {canChoose && <button type="button" disabled={busy} onClick={enable} className={PRIMARY}>{t.enable}</button>}
        <button type="button" onClick={onClose} className={SECONDARY}>{canChoose ? t.notNow : t.close}</button>
      </div>
    </DialogFrame>
  );
}

/**
 * «تقدر توقفه في أي وقت من الإعدادات»: the owner's switch, in the settings'
 * data tab. Turning it on shows the same notice first.
 */
export function AssistantOptInSetting() {
  const { t } = useText();
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const read = () => { void fetchAssistantStatus().then(setStatus).catch(() => setStatus(null)); };
  useEffect(read, []);

  // The platform has it off, or this person is not the owner: nothing to switch.
  if (!status || !status.isEnabled || !status.canOptIn) return null;

  const turnOff = async () => {
    setBusy(true);
    setFailed(false);
    const ok = await setAssistantOptIn(false);
    setBusy(false);
    if (ok) read(); else setFailed(true);
  };

  return (
    <section data-assistant-setting="" className="space-y-3 rounded-2xl border border-border bg-surface-muted p-5">
      <h4 className="text-lg font-black text-content">{t.settingTitle}</h4>
      <p className="text-sm font-bold leading-relaxed text-content-muted">
        {status.optedIn ? t.on : t.off}{status.provider ? ` ${t.notice(status.provider)}` : ''}
      </p>
      {failed && <p role="alert" className="text-sm font-black text-danger">{t.failed}</p>}
      {status.optedIn
        ? <button type="button" disabled={busy} onClick={turnOff} className={`${SECONDARY} flex-none`}>{t.turnOff}</button>
        : <button type="button" onClick={() => setAsking(true)} className={`${PRIMARY} flex-none`}>{t.turnOn}</button>}
      {asking && <AssistantOptInNotice status={status} onClose={() => setAsking(false)} onEnabled={() => { setAsking(false); read(); }} />}
    </section>
  );
}
