import { useEffect, useState } from 'react';
import type { PaymentMethod } from '../../types';

/** The till's way to pay: one of the order's ways, or «نقدي + شبكة» (seen-split-payment-task.md, phase 3). */
export type PosPayWay = PaymentMethod | 'split';

/** seen-split-large-files-task.md: the till's payment state, moved as it was from src/components/POS.tsx. */
export function usePosPayment() {
  const [paymentMethod, setPaymentMethod] = useState<PosPayWay>('cash');
  const [paidAmount, setPaidAmount] = useState<number>(0);
  // The cash part of «نقدي + شبكة»; a sale done (nothing paid yet) starts the next at none.
  const [paidCash, setPaidCash] = useState<number>(0);
  useEffect(() => { if (paidAmount === 0) setPaidCash(0); }, [paidAmount]);
  return { paymentMethod, setPaymentMethod, paidAmount, setPaidAmount, paidCash, setPaidCash };
}
