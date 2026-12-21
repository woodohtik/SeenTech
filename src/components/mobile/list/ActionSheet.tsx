import React from 'react';
import { Sheet, SheetItem, SheetRule } from '../Sheet';

export interface SheetAction {
  key: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  /** Delete, cancel: last, after a rule, in red. */
  danger?: boolean;
}

interface ActionSheetProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  /** What the sheet shows before its actions: an order's steps, its money. */
  head?: React.ReactNode;
  children?: React.ReactNode;
  actions: SheetAction[];
  /** The main button, fixed under the thumb. */
  main?: { label: string; onClick: () => void };
}

/** The actions in the order shown: the safe ones, then the dangerous ones. */
export function orderActions(actions: SheetAction[]): { safe: SheetAction[]; danger: SheetAction[] } {
  return { safe: actions.filter((a) => !a.danger), danger: actions.filter((a) => a.danger) };
}

/**
 * seen-mobile-first-task.md, rule 4: a card's every action by its plain name; the dangerous ones (delete,
 * cancel) set apart at the end, in red. Each closes the sheet before it acts.
 */
export function ActionSheet({ open, onClose, title, head, children, actions, main }: ActionSheetProps) {
  const { safe, danger } = orderActions(actions);
  const item = (a: SheetAction) => (
    <SheetItem key={a.key} icon={a.icon} danger={a.danger} onClick={() => { onClose(); a.onClick(); }}>{a.label}</SheetItem>
  );
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      head={head}
      footer={main ? <button type="button" onClick={() => { onClose(); main.onClick(); }} className="h-12 flex-1 rounded-xl bg-brand text-[0.9375rem] font-black text-white">{main.label}</button> : undefined}
    >
      {children}
      {safe.map(item)}
      {danger.length > 0 && <><SheetRule />{danger.map(item)}</>}
    </Sheet>
  );
}
