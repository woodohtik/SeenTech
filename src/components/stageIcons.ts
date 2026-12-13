/**
 * The icon of each work stage, by its meaning (seen-full-live-test-2026-12-13-task.md, ت7): one dictionary for the
 * status menu (orderStatusConfig) and the customer's tracking page. Before, «خياطة» had a clock, «تطريز» a ticked
 * box. lucide has no needle and no iron: thread for sewing, a flower pattern for embroidery, a box for packing.
 */
import { Scissors, Spool, Flower2, Package, CheckCircle2, Truck } from 'lucide-react';

export const STAGE_ICONS = {
  cutting: Scissors,
  sewing: Spool,
  embroidery: Flower2,
  ironing_packaging: Package,
  ready: CheckCircle2,
  delivered: Truck,
} as const;
