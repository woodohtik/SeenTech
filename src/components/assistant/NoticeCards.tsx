// The two notice cards of the assistant's answers -- the guided tour offer
// and the refusal -- moved unchanged out of DataCard.tsx
// (seen-assistant-speed-task.md, phase 3, to keep it under its size cap).
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Compass, Lock } from 'lucide-react';

// بطاقة "جولة تعليمية مخصّصة" — تظهر بعد شرح المساعد لأي "كيف أضيف/أنشئ..."
// (guidedTour tool, action="offer") بزر توجيه فعلي للمستخدم، أو كإشعار عابر
// عندما يوافق المستخدم نصياً على عرض سابق (action="start").
export function GuidedTourCard({ topic, action, onStartTour }: { topic: string; action: string; onStartTour: (topic: string) => void }) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<'pending' | 'accepted' | 'dismissed'>('pending');

  if (action === 'start' || choice === 'accepted') {
    return (
      <div role="status" className="border border-border rounded-[12px] px-4 py-3.5 flex items-center gap-3 text-[15px] font-semibold text-content">
        <Compass size={22} className="shrink-0 text-brand" aria-hidden="true" />
        <span>{t('ai.guided_tour_starting')}</span>
      </div>
    );
  }
  if (choice === 'dismissed') return null;

  return (
    <section className="border border-border rounded-[12px] p-4 flex flex-col gap-3 text-[15px] text-content">
      <h4 className="m-0 flex items-center gap-2 font-sans text-[15px] font-semibold">
        <Compass size={22} className="shrink-0 text-brand" aria-hidden="true" />
        <span>{t('ai.tour_question')}</span>
      </h4>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => { setChoice('accepted'); onStartTour(topic); }}
          className="min-h-12 px-5 rounded-[12px] bg-brand text-white text-[15px] font-semibold hover:bg-brand/90"
        >
          {t('ai.guided_tour_yes')}
        </button>
        <button
          type="button"
          onClick={() => setChoice('dismissed')}
          className="min-h-12 px-4 rounded-[12px] text-[15px] font-semibold text-brand hover:bg-surface-muted"
        >
          {t('ai.guided_tour_no')}
        </button>
      </div>
    </section>
  );
}

export function DeniedCard({ message }: { message?: string }) {
  const { t } = useTranslation();
  return (
    <div className="border border-border rounded-[12px] px-4 py-3.5 flex gap-3 text-[15px] text-content">
      <Lock size={22} className="shrink-0 mt-1 text-content-muted" aria-hidden="true" />
      <span>{message || t('ai.denied_default')}</span>
    </div>
  );
}
