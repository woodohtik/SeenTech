import React from 'react';
import { useTranslation } from 'react-i18next';

/** A tab's own read: grey while it loads, a line when it fails or is empty, else its rows. */
export function SectionState({ q, empty, emptyText, children }: {
  q: { isLoading: boolean; isError: boolean; refetch?: () => unknown };
  empty: boolean;
  emptyText: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  if (q.isLoading) return <div className="mt-3 h-24 rounded-xl bg-surface-muted animate-pulse" />;
  if (q.isError) {
    return (
      <p className="py-4 text-sm font-bold text-danger flex items-center gap-2">
        {t('saas.tenant_page.load_failed')}
        {q.refetch && <button type="button" onClick={() => void q.refetch?.()} className="underline">{t('saas.tenant_page.retry')}</button>}
      </p>
    );
  }
  if (empty) return <p className="py-4 text-sm font-bold text-content-muted">{emptyText}</p>;
  return <>{children}</>;
}
