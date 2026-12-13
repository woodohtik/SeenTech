import React from 'react';
import { Inbox } from 'lucide-react';

/** The one empty state (seen-readings-design-task.md, phase 1): an icon and a line. */
export function ReadingEmpty({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <p className="m-0 flex items-center gap-2 py-2 text-sm font-bold text-content-muted">
      <span aria-hidden="true" className="shrink-0 text-content-muted/70">{icon ?? <Inbox size={18} />}</span>
      <span className="min-w-0">{children}</span>
    </p>
  );
}
