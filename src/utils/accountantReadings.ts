/**
 * The accountant's readings (seen-reports-by-role-study.md, section 3.3,
 * phase 3). Pure: the home page loads the rows, these count them. What is
 * owed, by age, is counted in the database since phase 5b
 * (public.report_money_readings).
 */
/** A cash difference beyond this, either way, shows red (question 6). */
export const CASH_DIFFERENCE_LIMIT = 10;

export function flagShiftDifferences(rows: ReadonlyArray<{ id: string; staff_name: string | null; end_time: string | null; discrepancy: number | string | null }>) {
  return rows.map((r) => {
    const difference = Number(r.discrepancy) || 0;
    return { id: r.id, staffName: r.staff_name ?? '', endTime: r.end_time, difference, flagged: Math.abs(difference) > CASH_DIFFERENCE_LIMIT };
  });
}

/** This month: from its first local midnight to the next month's. */
export function monthRange(now: Date = new Date()) {
  return { from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(), to: new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString() };
}

/** A VAT quarter (1-4) of a year, as local midnights. */
export function quarterRange(year: number, quarter: number) {
  return { from: new Date(year, (quarter - 1) * 3, 1).toISOString(), to: new Date(year, quarter * 3, 1).toISOString() };
}
