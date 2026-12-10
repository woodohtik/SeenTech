import React from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { IconInput } from '../ui/IconInput';
import { ShopFlag } from './SubscriptionStateBadge';
import type { ShopFilter, ShopRow } from './shopRows';

/** The flags beside a shop's name on the platform lists. */
export function ShopFlags({ row }: { row: ShopRow }) {
  const { t } = useTranslation();
  if (!row.isTest && !row.duplicate && !row.unpaid) return null;
  return (
    <span className="flex flex-wrap gap-1 mt-1">
      {row.isTest && <ShopFlag tone="muted">{t('saas.console.flag.test')}</ShopFlag>}
      {row.unpaid && <ShopFlag tone="danger">{t('saas.console.flag.unpaid')}</ShopFlag>}
      {row.duplicate && <ShopFlag tone="warning">{t('saas.console.flag.duplicate')}</ShopFlag>}
    </span>
  );
}

function Toggle({ checked, onChange, label, count }: { checked: boolean; onChange: (v: boolean) => void; label: string; count?: number }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-black text-content select-none">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-[var(--brand)]" />
      <span>{label}{count !== undefined && <span className="text-content-muted"> ({count})</span>}</span>
    </label>
  );
}

/** Search, «إخفاء محلات الاختبار» (on by default), «باقة مدفوعة بدون دفعة» only. */
export function ShopFilterBar({ filter, onChange, unpaidCount, children }: {
  filter: ShopFilter;
  onChange: (f: ShopFilter) => void;
  unpaidCount: number;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3 main-900:flex-row main-900:items-center main-900:flex-wrap">
      <div className="w-full main-900:w-80">
        <IconInput type="search" value={filter.search} onChange={(e) => onChange({ ...filter, search: e.target.value })}
          placeholder={t('saas.console.search_shops')} startIcon={Search} className="rounded-xl" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Toggle checked={filter.hideTest} onChange={(hideTest) => onChange({ ...filter, hideTest })} label={t('saas.console.filter.hide_test')} />
        <Toggle checked={filter.unpaidOnly} onChange={(unpaidOnly) => onChange({ ...filter, unpaidOnly })} label={t('saas.console.flag.unpaid')} count={unpaidCount} />
        {children}
      </div>
    </div>
  );
}
