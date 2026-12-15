import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft, ClipboardList, Edit2, Layers, MoreHorizontal, Plus, Tag, Trash2, Upload } from 'lucide-react';
import type { InventoryItem } from '../../types';
import { Sheet, SheetItem } from '../mobile/Sheet';
import { ChipFilterBar } from '../mobile/list/ChipFilterBar';
import { ListCard, ListCards } from '../mobile/list/ListCard';
import { ActionSheet, type SheetAction } from '../mobile/list/ActionSheet'; import { PhoneOnly } from '../mobile/ShellOnly';

const PAGE = 20;
const LOW = '__low';

export interface InventoryMobileProps {
  items: InventoryItem[];
  shown: InventoryItem[];
  stock: (id: string) => number;
  categories: { value: string; label: string }[];
  categoryOf: (item: InventoryItem) => string | null | undefined;
  category: string; onCategory: (c: string) => void;
  lowOnly: boolean; onLowOnly: (on: boolean) => void;
  can: (permission: string) => boolean;
  /** The page's other tabs (transfers, reports, the stock take), opened from ⋯. */
  tabs: { key: string; label: string }[]; onTab: (key: string) => void;
  on: {
    add: () => void; importItems: () => void; transfer: () => void; edit: (i: InventoryItem) => void; stockIn: (i: InventoryItem) => void;
    adjust: (i: InventoryItem) => void; labels: (i: InventoryItem) => void; rolls: (i: InventoryItem) => void; remove: (id: string) => void;
  };
}

/**
 * seen-mobile-first-task.md, phase 2: «المخزون» under 1024px -- chips (all, low, the categories), a card per item
 * with its quantity and ONE button (stock in), every action in its sheet with «حذف» last; the page's tools and
 * tabs in ⋯. Spec: docs/responsive/specs/mobile-list.md.
 */
export function InventoryMobile({ items, shown, stock, categories, categoryOf, category, onCategory, lowOnly, onLowOnly, can, tabs, onTab, on }: InventoryMobileProps) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<InventoryItem | null>(null);
  const [tools, setTools] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const low = (i: InventoryItem) => stock(i.id) <= (i.minThreshold || 0);
  const chips = [
    { key: 'all', label: t('mobile.orders.all'), count: items.length },
    { key: LOW, label: t('inventory.low_stock'), count: items.filter(low).length },
    ...categories.map((c) => ({ key: c.value, label: c.label, count: items.filter((i) => categoryOf(i) === c.value).length })).filter((c) => c.count > 0 || c.key === category),
  ].filter((c) => c.key === 'all' || c.count > 0 || c.key === (lowOnly ? LOW : category));
  const value = lowOnly ? LOW : category;
  const pick = (key: string) => { setLimit(PAGE); onLowOnly(key === LOW); onCategory(key === LOW ? 'all' : key); };
  const label = (key: string | null | undefined) => categories.find((c) => c.value === key)?.label;

  const actions = (i: InventoryItem): SheetAction[] => [
    ...(can('inventory.create') ? [{ key: 'in', label: t('inventory.stock_in'), icon: <Plus size={20} />, onClick: () => on.stockIn(i) }] : []),
    ...(can('inventory.edit') ? [{ key: 'edit', label: t('common.edit'), icon: <Edit2 size={20} />, onClick: () => on.edit(i) }] : []),
    ...((i as { track_rolls?: boolean }).track_rolls ? [{ key: 'rolls', label: t('inventory.rolls.menu'), icon: <Layers size={20} />, onClick: () => on.rolls(i) }] : []),
    ...(!(i as { is_service?: boolean }).is_service ? [{ key: 'labels', label: t('inventory.labels.menu'), icon: <Tag size={20} />, onClick: () => on.labels(i) }] : []),
    ...(can('inventory.reconcile') ? [{ key: 'adjust', label: t('inventory.adjust'), icon: <ClipboardList size={20} />, onClick: () => on.adjust(i) }] : []),
    ...(can('inventory.delete') ? [{ key: 'delete', label: t('common.delete'), icon: <Trash2 size={20} />, onClick: () => on.remove(i.id), danger: true }] : []),
  ];

  return (
    <PhoneOnly><div className="lg:hidden">
      <ChipFilterBar
        chips={chips} value={value} onChange={pick} label={t('inventory.stock_list')}
        end={(
          <button type="button" onClick={() => setTools(true)} aria-label={t('mobile.page_tools')} className="ms-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-content-muted active:bg-content/5">
            <MoreHorizontal size={20} aria-hidden />
          </button>
        )}
      />
      {shown.length === 0 ? (
        <p className="py-10 text-center text-sm font-bold text-content-muted">{t('common.no_results')}</p>
      ) : (
        <ListCards label={t('inventory.stock_list')}>
          {shown.slice(0, limit).map((i) => (
            <ListCard
              key={i.id}
              title={i.name}
              meta={[label(categoryOf(i)), i.sku ? <span dir="ltr">{i.sku}</span> : null].filter(Boolean) as React.ReactNode[]}
              status={low(i) ? { label: t('inventory.low_stock'), tone: 'danger' } : undefined}
              figure={<>{t('inventory.total_stock')} <b className={low(i) ? 'font-black text-danger' : 'font-black text-content'}>{stock(i.id)}</b></>}
              primary={can('inventory.create') ? { label: t('inventory.stock_in'), onClick: () => on.stockIn(i), quiet: true } : undefined}
              onOpen={() => setChosen(i)}
            />
          ))}
        </ListCards>
      )}
      {shown.length > limit && (
        <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="mt-3 h-11 w-full rounded-xl border border-border bg-surface text-sm font-black text-brand">{t('mobile.list_more')}</button>
      )}

      <Sheet open={tools} onClose={() => setTools(false)} title={t('mobile.page_tools')}>
        {can('inventory.create') && <SheetItem icon={<Plus size={20} />} onClick={() => { setTools(false); on.add(); }}>{t('inventory.add_item')}</SheetItem>}
        {can('inventory.create') && <SheetItem icon={<Upload size={20} />} onClick={() => { setTools(false); on.importItems(); }}>{t('inventory.bulk_import_button')}</SheetItem>}
        {can('inventory.transfer') && <SheetItem icon={<ArrowRightLeft size={20} />} onClick={() => { setTools(false); on.transfer(); }}>{t('inventory.transfer_stock')}</SheetItem>}
        {tabs.map((tab) => <SheetItem key={tab.key} icon={<Layers size={20} />} onClick={() => { setTools(false); onTab(tab.key); }}>{tab.label}</SheetItem>)}
      </Sheet>

      <ActionSheet open={!!chosen} onClose={() => setChosen(null)} title={chosen?.name ?? ''} actions={chosen ? actions(chosen) : []} />
    </div></PhoneOnly>
  );
}
