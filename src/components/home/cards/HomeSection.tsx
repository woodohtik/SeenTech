import React from 'react';
import { useTranslation } from 'react-i18next';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingEmpty } from '../../readings/ReadingEmpty';

/**
 * A section (seen-reports-by-role-study.md, phase 3), now a thin wrapper
 * over the readings' card (seen-readings-design-task.md, phase 2): the home
 * cards use ReadingCard themselves; «شغلي» (MyWork) still comes through here.
 */
export function HomeSection({ title, icon, action, testId, children }: {
  title: string; icon?: React.ReactNode; action?: React.ReactNode; testId?: string; children: React.ReactNode;
}) {
  return <ReadingCard title={title} icon={icon} action={action} testId={testId}>{children}</ReadingCard>;
}

/** The quiet line a section shows when it has nothing: the readings' empty state. */
export function HomeEmpty({ children }: { children: React.ReactNode }) {
  return <ReadingEmpty>{children}</ReadingEmpty>;
}

/** A part whose figures did not load: says so once, in a card's frame (not «loading» forever). */
export function HomeFailed() {
  const { t } = useTranslation();
  return (
    <div className="flex h-full min-h-[118px] items-center rounded-2xl border border-border bg-surface p-4">
      <ReadingEmpty>{t('home.load_failed')}</ReadingEmpty>
    </div>
  );
}
