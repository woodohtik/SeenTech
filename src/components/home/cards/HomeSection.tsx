import React from 'react';

/** A home page's section: its title and what is in it (seen-reports-by-role-study.md, phase 3). */
export function HomeSection({ title, icon, action, testId, children }: {
  title: string; icon?: React.ReactNode; action?: React.ReactNode; testId?: string; children: React.ReactNode;
}) {
  return (
    <section className="p-5 rounded-3xl border border-border bg-surface space-y-3 min-w-0" data-testid={testId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-black text-content flex items-center gap-2">{icon}{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The quiet line a section shows when it has nothing. */
export function HomeEmpty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm font-bold text-content-muted">{children}</p>;
}
