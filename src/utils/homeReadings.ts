/**
 * An order on the home pages' lists (seen-reports-by-role-study.md, phase 3).
 * The readings themselves are counted in the database since phase 5a
 * (public.report_open_order_readings; components/home/openOrderReadings.ts).
 */
import type { OrderStatusLike } from './orderStage';

export interface HomeOrder extends OrderStatusLike {
  id: string;
  deliveryDate?: string | null;
  remainingAmount?: number | null;
  assignedTailorId?: string | null;
  orderNumber?: number | string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  totalAmount?: number | null;
  trackingToken?: string | null;
}
