import { useState } from 'react';
import type { PaymentMethod } from '../../types';

/** seen-split-large-files-task.md: the till's payment state, moved as it was from src/components/POS.tsx. */
export function usePosPayment() {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidAmount, setPaidAmount] = useState<number>(0);
  return { paymentMethod, setPaymentMethod, paidAmount, setPaidAmount };
}
