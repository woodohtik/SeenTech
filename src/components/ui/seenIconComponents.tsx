import React from 'react';
import { Icon, type IconName } from './Icon';

/**
 * seen-own-icons-task.md: the shop's own icons where a screen takes an icon as a component
 * (`icon={...}` of a section, a tab, a filter), sized and coloured as a lucide icon is.
 */
export type SeenIconComponent = React.FC<{ size?: number | string; className?: string; strokeWidth?: number | string; 'aria-hidden'?: boolean | 'true' | 'false' }>;

function seenIcon(name: IconName): SeenIconComponent {
  const Drawn: SeenIconComponent = ({ size = 20, className, strokeWidth }) => <Icon name={name} size={size} className={className} strokeWidth={strokeWidth} />;
  Drawn.displayName = `SeenIcon(${name})`;
  return Drawn;
}

/** Test data the shop can clear: a tailor's chalk mark, not a flash. */
export const ChalkIcon = seenIcon('seen-chalk');
/** Money: the riyal's own sign, never a dollar. */
export const RiyalIcon = seenIcon('seen-riyal');
export const PrinterIcon = seenIcon('printer');
export const ReceiptIcon = seenIcon('receipt');
export const ChecklistIcon = seenIcon('clipboard-list');
export const ChartLineIcon = seenIcon('chart-line');
export const InvoiceIcon = seenIcon('file-invoice');
export const CardIcon = seenIcon('credit-card');
export const FlagIcon = seenIcon('flag');
export const BishtIcon = seenIcon('seen-bisht');
export const RulerIcon = seenIcon('ruler-measure');
/** A piece's style choices (collar, cuffs, pockets): its pattern. */
export const PatternIcon = seenIcon('seen-pattern');
