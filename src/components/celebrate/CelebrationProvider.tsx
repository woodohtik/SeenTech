import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { PermissionKey } from '../../types';
import { useShopHasOrders } from '../../hooks/useShopHasOrders';
import CelebrationCard from './CelebrationCard';
import { onCelebration, type Celebration } from './celebrate';
import { milestoneAction, milestoneRank } from './milestones';

interface Props {
  tenantId: string | null | undefined;
  hasPermission: (p: PermissionKey) => boolean;
}

/**
 * Shows the «مبروك» that celebrate() claimed (seen-first-time-celebrations-task.md, phase 2). One card
 * at a time: a lesser one arriving while a card shows was claimed and stays quiet (question 5); a
 * greater one takes its place. Mounted in the app's frame (Layout).
 */
export default function CelebrationProvider({ tenantId, hasPermission }: Props) {
  const [current, setCurrent] = useState<Celebration | null>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const shopHasOrders = useShopHasOrders(tenantId ?? null);

  useEffect(() => onCelebration((next) => {
    setCurrent((shown) => (shown && milestoneRank(shown.key) <= milestoneRank(next.key) ? shown : next));
  }), []);

  if (!current) return null;
  const action = milestoneAction(current.key, current.ctx, { pathname, shopHasOrders, hasPermission });
  return (
    <CelebrationCard
      key={current.key}
      milestone={current.key}
      action={action}
      onAct={(to) => { setCurrent(null); navigate(to); }}
      onClose={() => setCurrent(null)}
    />
  );
}
