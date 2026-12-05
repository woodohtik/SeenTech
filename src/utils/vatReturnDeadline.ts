/**
 * The next VAT return (seen-reports-by-role-study.md, ف13). Quarterly -- the
 * return of a shop whose annual supplies are up to 40 million riyals; above
 * that it is monthly (ZATCA). Due on the last day of the month after the
 * quarter. The quarter just ended until its deadline passes, then the current.
 */
import { localDateKey } from './orderLateness';

export interface VatReturnDue {
  year: number;
  quarter: 1 | 2 | 3 | 4;
  /** YYYY-MM-DD */
  deadline: string;
  daysLeft: number;
}

const DAY = 24 * 60 * 60 * 1000;

function dueOf(year: number, quarter: number): Date {
  // The month after the quarter's last month (0-based: 3 * quarter), its last day.
  return new Date(year, 3 * quarter + 1, 0);
}

export function nextVatReturn(now: Date = new Date()): VatReturnDue {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const current = Math.floor(now.getMonth() / 3) + 1;
  let year = now.getFullYear();
  let quarter = current - 1;
  if (quarter === 0) { quarter = 4; year -= 1; }
  if (dueOf(year, quarter) < today) { year = now.getFullYear(); quarter = current; }
  const due = dueOf(year, quarter);
  return {
    year,
    quarter: quarter as VatReturnDue['quarter'],
    deadline: localDateKey(due),
    daysLeft: Math.round((due.getTime() - today.getTime()) / DAY),
  };
}
