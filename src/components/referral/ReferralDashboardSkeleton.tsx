import React from 'react';

/** The referral page's own loading shape (no app sidebar): also the partner portal's while signing in (MainSkeleton). Small, so the first bundle can carry it. */
export default function ReferralDashboardSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="h-56 animate-pulse rounded-2xl bg-surface-muted" />
      <div className="grid grid-cols-1 gap-4 @min-[720px]:grid-cols-[1.2fr_1fr]">
        <div className="h-48 animate-pulse rounded-2xl bg-surface-muted" />
        <div className="h-48 animate-pulse rounded-2xl bg-surface-muted" />
      </div>
      <div className="h-40 animate-pulse rounded-2xl bg-surface-muted" />
    </div>
  );
}
