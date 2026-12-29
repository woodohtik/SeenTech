import React from 'react';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { Icon } from './Icon';
import { verticalIcon, type VerticalIconKind } from './verticalIcons';

/** «مبروك» or «الأفضل» drawn in the shop's own world (verticalIcons.ts). */
export function VerticalIcon({ kind, size = 20, className }: { kind: VerticalIconKind; size?: number; className?: string }) {
  const { vertical } = useVerticalConfig();
  return <Icon name={verticalIcon(kind, vertical)} size={size} className={className} />;
}
