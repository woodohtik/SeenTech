/**
 * The help clips that are recorded (seen-help-clips-real-task.md §1): which shop each is filmed in (the
 * customer video whose shop it is: seed.ts), where it opens, its steps' lines in order (help.clips.<id>.sN,
 * the words under the video), the room around its steps in the cut, and the files of the screens it shows:
 * a change to one of them after the clip was recorded is what helpClips.stale.test.ts warns of.
 */
import type { Helpers } from '../types';
import { cashClip } from './scenarios/cash';
import { customersClip } from './scenarios/customers';
import { newOrderClip } from './scenarios/new-order';
import { ordersClip } from './scenarios/orders';

export type ClipId = 'orders' | 'new_order' | 'customers' | 'cash';

export interface ClipDefinition {
  id: ClipId;
  /** The customer video whose shop this is (seedVideoShop): 7's shift is closed, the others' open. */
  shop: number;
  start: string;
  capKeys: string[];
  /** CSS px around the steps' spotlights. */
  pad: number;
  /** Paths or folders (ending in /) of the screens in the clip. */
  watch: string[];
  run(h: Helpers): Promise<void>;
}

const keys = (id: ClipId, n: number) => Array.from({ length: n }, (_, i) => `help.clips.${id}.s${i + 1}`);

export const CLIP_DEFINITIONS: ClipDefinition[] = [
  {
    id: 'orders', shop: 6, start: '/orders', capKeys: keys('orders', 3), pad: 20,
    watch: ['src/components/Orders.tsx', 'src/components/orders/OrdersFilters.tsx', 'src/components/orders/OrdersList.tsx', 'src/components/ui/SmartSelect.tsx'],
    run: ordersClip,
  },
  {
    id: 'new_order', shop: 5, start: '/orders/new?from=orders', capKeys: keys('new_order', 3), pad: 20,
    watch: ['src/components/orders/NewOrderPage.tsx', 'src/components/orders/form/', 'src/components/TailoringOrderForm.tsx'],
    run: newOrderClip,
  },
  {
    id: 'customers', shop: 4, start: '/customers', capKeys: keys('customers', 3), pad: 60,
    watch: ['src/components/customers/CustomerForm.tsx', 'src/components/customers/CustomerFormPage.tsx', 'src/components/measurements/'],
    run: customersClip,
  },
  {
    id: 'cash', shop: 7, start: '/sales', capKeys: keys('cash', 3), pad: 20,
    watch: ['src/components/ShiftManager.tsx', 'src/components/CashOperationsModal.tsx', 'src/components/Sales.tsx'],
    run: cashClip,
  },
];

export const clipDefinition = (id: string): ClipDefinition => {
  const d = CLIP_DEFINITIONS.find((c) => c.id === id);
  if (!d) throw new Error(`no help clip «${id}»: ${CLIP_DEFINITIONS.map((c) => c.id).join(', ')}`);
  return d;
};
