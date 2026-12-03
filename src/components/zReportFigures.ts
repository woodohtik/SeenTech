import type { ShiftTotals } from '../types';

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The shift report's derived figures (seen-live-audit-round4-2026-12-03-task.md):
 * - M2: net sales are the sales less the returns (a 60 sale taken back is 0, not 60);
 * - M3: the money taken for orders not sold in the shift (close_shift's
 *   orderCollections), or null for a shift closed before it was counted.
 */
export function zReportFigures(totals: ShiftTotals) {
  const netSales = round2((Number(totals.totalSales) || 0) - (Number(totals.totalReturns) || 0));
  return {
    netSales,
    netBeforeTax: round2(netSales - (Number(totals.taxes) || 0)),
    orderCollections: typeof totals.orderCollections === 'number' ? totals.orderCollections : null,
  };
}
