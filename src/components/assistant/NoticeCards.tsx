// The refusal card of the assistant's answers, moved unchanged out of DataCard.tsx
// (seen-assistant-speed-task.md, phase 3, to keep it under its size cap). The guided
// tour's offer is buttons under Salem's bubble now (chat/QuickReplies.tsx TourReplies).
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';

export function DeniedCard({ message }: { message?: string }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-[6px] border-s-4 border-[var(--sc-accent,var(--brand))] bg-[var(--sc-card,var(--surface))] px-4 py-3 flex gap-3 text-[15px] text-[var(--sc-ink,var(--content))]">
      <Lock size={22} className="shrink-0 mt-1 text-content-muted" aria-hidden="true" />
      <span>{message || t('ai.denied_default')}</span>
    </div>
  );
}
