import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Edit2, FileText, Info, Ruler, ShoppingBag, Trash2 } from 'lucide-react';
import type { Customer } from '../../types';
import { newOrderPath } from '../orders/newOrderPath';
import { ChipFilterBar } from '../mobile/list/ChipFilterBar';
import { FilterRow, FilterSheet } from '../mobile/list/FilterSheet';
import { ListCard, ListCards } from '../mobile/list/ListCard';
import { ActionSheet, type SheetAction } from '../mobile/list/ActionSheet';
import { PriceDisplay } from '../PriceDisplay'; import { PhoneOnly } from '../mobile/ShellOnly';

type Balance = 'all' | 'debtor' | 'creditor' | 'balanced';
type Kind = 'all' | 'measurements' | 'recent';
type Sort = 'date' | 'date_asc' | 'name' | 'balance_desc';
const PAGE = 20;

/** Who owes the shop (balance above 0), whom it owes (below), and the rest. */
export function balanceCounts(customers: { id: string }[], balances: Record<string, number>): Record<Balance, number> {
  const b = (id: string) => balances[id] ?? 0;
  return {
    all: customers.length,
    debtor: customers.filter((c) => b(c.id) > 0).length,
    creditor: customers.filter((c) => b(c.id) < 0).length,
    balanced: customers.filter((c) => b(c.id) === 0).length,
  };
}

export interface CustomersMobileProps {
  customers: Customer[];
  shown: Customer[];
  balances: Record<string, number>;
  orderCounts: Record<string, number>;
  balance: Balance; onBalance: (b: Balance) => void;
  kind: string; onKind: (k: Kind) => void;
  sort: Sort; onSort: (s: Sort) => void;
  measurements: boolean;
  can: { create: boolean; edit: boolean; remove: boolean };
  on: { details: (c: Customer) => void; statement: (c: Customer) => void; edit: (c: Customer) => void; measure: (c: Customer) => void; remove: (id: string) => void };
}

/**
 * seen-mobile-first-task.md, phase 2: «العملاء» under 1024px -- chips by balance, the type and the order in a
 * sheet, a card per customer with ONE button (the statement for one who owes, else a new order). Spec:
 * docs/responsive/specs/mobile-list.md.
 */
export function CustomersMobile({ customers, shown, balances, orderCounts, balance, onBalance, kind, onKind, sort, onSort, measurements, can, on }: CustomersMobileProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [filterOpen, setFilterOpen] = useState(false);
  const [chosen, setChosen] = useState<Customer | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const counts = balanceCounts(customers, balances);
  const chips = ([
    ['all', t('mobile.orders.all')], ['debtor', t('customers.debtor')], ['creditor', t('customers.creditor')], ['balanced', t('customers.filter_balanced_zero')],
  ] as const).filter(([key]) => key === 'all' || key === balance || counts[key] > 0).map(([key, label]) => ({ key, label, count: counts[key] }));
  const filtersOn = Number(kind !== 'all') + Number(sort !== 'date');
  const owed = (c: Customer) => balances[c.id] ?? 0;

  const primary = (c: Customer) => (owed(c) > 0
    ? { label: t('customers.account_statement'), onClick: () => on.statement(c), quiet: true }
    : can.create ? { label: t('orders.create_new_order'), onClick: () => navigate(newOrderPath('customers', c.id)), quiet: true } : undefined);
  const actions = (c: Customer): SheetAction[] => [
    { key: 'details', label: t('customers.view_full_profile'), icon: <Info size={20} />, onClick: () => on.details(c) },
    { key: 'statement', label: t('customers.account_statement'), icon: <FileText size={20} />, onClick: () => on.statement(c) },
    ...(can.create ? [{ key: 'order', label: t('orders.create_new_order'), icon: <ShoppingBag size={20} />, onClick: () => navigate(newOrderPath('customers', c.id)) }] : []),
    ...(measurements ? [{ key: 'measure', label: t('customers.send_measurements_link'), icon: <Ruler size={20} />, onClick: () => on.measure(c) }] : []),
    ...(can.edit ? [{ key: 'edit', label: t('common.edit'), icon: <Edit2 size={20} />, onClick: () => on.edit(c) }] : []),
    ...(can.remove ? [{ key: 'delete', label: t('common.delete'), icon: <Trash2 size={20} />, onClick: () => on.remove(c.id), danger: true }] : []),
  ];

  return (
    <PhoneOnly><div className="lg:hidden">
      <ChipFilterBar chips={chips} value={balance} onChange={(b) => { setLimit(PAGE); onBalance(b); }} label={t('customers.filter_balance_label')} onFilter={() => setFilterOpen(true)} filtersOn={filtersOn} />
      {shown.length === 0 ? (
        <p className="py-10 text-center text-sm font-bold text-content-muted">{t('customers.no_results')}</p>
      ) : (
        <ListCards label={t('common.customers')}>
          {shown.slice(0, limit).map((c) => (
            <ListCard
              key={c.id}
              title={c.name}
              meta={[c.phone ? <span dir="ltr">{c.phone}</span> : null, orderCounts[c.id] ? `${t('common.orders')}: ${orderCounts[c.id]}` : null].filter(Boolean) as React.ReactNode[]}
              figure={owed(c) === 0 ? undefined : (
                <>{t(owed(c) > 0 ? 'customers.debtor' : 'customers.creditor')} <b className={owed(c) > 0 ? 'font-black text-danger' : 'font-black text-success'}><PriceDisplay amount={Math.abs(owed(c))} /></b></>
              )}
              primary={primary(c)}
              onOpen={() => setChosen(c)}
            />
          ))}
        </ListCards>
      )}
      {shown.length > limit && (
        <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="mt-3 h-11 w-full rounded-xl border border-border bg-surface text-sm font-black text-brand">{t('mobile.list_more')}</button>
      )}

      <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} title={t('customers.filters')} results={shown.length} onClear={() => { onBalance('all'); onKind('all'); onSort('date'); }}>
        <FilterRow label={t('customers.filter_type_label')} value={(kind === 'measurements' || kind === 'recent' ? kind : 'all') as Kind} onChange={onKind}
          chips={[{ key: 'all', label: t('mobile.orders.all') }, ...(measurements ? [{ key: 'measurements' as const, label: t('customers.filter_measurements') }] : []), { key: 'recent', label: t('customers.filter_recent') }]} />
        <FilterRow label={t('mobile.orders.sort')} value={sort} onChange={onSort}
          chips={[{ key: 'date', label: t('customers.sort_recent') }, { key: 'date_asc', label: t('customers.sort_oldest') }, { key: 'name', label: t('customers.sort_name') }, { key: 'balance_desc', label: t('customers.sort_highest_debt') }]} />
      </FilterSheet>

      <ActionSheet open={!!chosen} onClose={() => setChosen(null)} title={chosen?.name ?? ''} actions={chosen ? actions(chosen) : []} />
    </div></PhoneOnly>
  );
}
