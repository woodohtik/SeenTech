interface DebtOrderSummary {
  id: string;
  orderNumber: number;
  orderDate: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
}

export type { DebtOrderSummary };
