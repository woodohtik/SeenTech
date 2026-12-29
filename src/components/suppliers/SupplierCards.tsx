import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Edit2, Trash2 } from 'lucide-react';
import { Icon } from '../ui/Icon';
import type { Supplier } from '../../types';
import { PriceDisplay } from '../PriceDisplay';
import { ListCard, ListCards } from '../mobile/list/ListCard';
import { ActionSheet, type SheetAction } from '../mobile/list/ActionSheet'; import { PhoneOnly } from '../mobile/ShellOnly';

export interface SupplierCardsProps {
  suppliers: Supplier[];
  onSelectLedger: (s: Supplier) => void;
  onOpenPayout: (s: Supplier) => void;
  onEdit: (s: Supplier) => void;
  onDelete: (id: string) => void;
}

/**
 * seen-mobile-first-task.md, phase 2: «سجل الموردين» under 1024px -- a card per supplier with what the shop
 * owes it and ONE button (a payout when it is owed, else the statement); the rest in its sheet, «حذف» last.
 */
export function SupplierCards({ suppliers, onSelectLedger, onOpenPayout, onEdit, onDelete }: SupplierCardsProps) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<Supplier | null>(null);
  const actions = (s: Supplier): SheetAction[] => [
    { key: 'ledger', label: t('procurement.statement_of_account_short'), icon: <BookOpen size={20} />, onClick: () => onSelectLedger(s) },
    { key: 'payout', label: t('procurement.payout_voucher'), icon: <Icon name="seen-riyal" size={20} />, onClick: () => onOpenPayout(s) },
    { key: 'edit', label: t('procurement.edit_supplier'), icon: <Edit2 size={20} />, onClick: () => onEdit(s) },
    { key: 'delete', label: t('procurement.delete_supplier'), icon: <Trash2 size={20} />, onClick: () => onDelete(s.id), danger: true },
  ];
  return (
    <PhoneOnly><div className="lg:hidden">
      <ListCards label={t('procurement.suppliers_registry')}>
        {suppliers.map((s) => (
          <ListCard
            key={s.id}
            title={s.name}
            meta={[s.contactPerson || null, s.phone ? <bdi dir="ltr">{s.phone}</bdi> : null].filter(Boolean) as React.ReactNode[]}
            status={s.balance > 0 ? { label: t('procurement.due_balance_label'), tone: 'danger' } : undefined}
            figure={<>{t('procurement.due_balance_label')} <b className={s.balance > 0 ? 'font-black text-danger' : 'font-black text-success'}><PriceDisplay amount={s.balance} /></b></>}
            primary={s.balance > 0
              ? { label: t('procurement.payout_voucher'), onClick: () => onOpenPayout(s) }
              : { label: t('procurement.statement_of_account_short'), onClick: () => onSelectLedger(s), quiet: true }}
            onOpen={() => setChosen(s)}
          />
        ))}
      </ListCards>
      <ActionSheet open={!!chosen} onClose={() => setChosen(null)} title={chosen?.name ?? ''} actions={chosen ? actions(chosen) : []} />
    </div></PhoneOnly>
  );
}
