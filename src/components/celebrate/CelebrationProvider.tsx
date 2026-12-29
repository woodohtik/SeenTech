import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { PermissionKey } from '../../types';
import { useShopHasOrders } from '../../hooks/useShopHasOrders';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { isOrdersModuleOn } from '../../services/verticalService';
import CelebrationCard from './CelebrationCard';
import { onCelebration, type Celebration } from './celebrate';
import { milestoneAction, milestoneRank } from './milestones';

interface Props {
  tenantId: string | null | undefined;
  hasPermission: (p: PermissionKey) => boolean;
  /** Salem's panel is open: the card waits and shows, with its full 8 seconds, once the panel closes. */
  held?: boolean;
}

/**
 * Shows the «مبروك» that celebrate() claimed (seen-first-time-celebrations-task.md, phase 2). One card
 * at a time: a lesser one arriving while a card shows was claimed and stays quiet (question 5); a
 * greater one takes its place. Mounted in the app's frame (Layout). While Salem's panel is open the card
 * waits (on the phone it covered the panel after Salem added the first fabric).
 */
export default function CelebrationProvider({ tenantId, hasPermission, held = false }: Props) {
  const [current, setCurrent] = useState<Celebration | null>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const shopHasOrders = useShopHasOrders(tenantId ?? null);
  const ordersOn = isOrdersModuleOn(useVerticalConfig().modules); // a ready-made shop has no «طلب جديد»

  useEffect(() => onCelebration((next) => {
    setCurrent((shown) => (shown && milestoneRank(shown.key) <= milestoneRank(next.key) ? shown : next));
  }), []);

  if (!current || held) return null;
  const action = milestoneAction(current.key, current.ctx, { pathname, shopHasOrders, hasPermission, ordersOn });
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
