import { useQuery } from '@tanstack/react-query';
import { loadMoneyReadings, riyadhDate } from '../home/moneyReadings';

/** The longest period public.report_money_readings reads (22023 past it). */
export const MAX_PERIOD_DAYS = 3660;

const back = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/**
 * The reports page's period (seen-reports-by-role-study.md, phase 5d): its
 * «من / إلى» as Riyadh days. No end is today; no start -- or one further
 * back -- is as far back as the database reads (ten years before the end).
 */
export function periodOf(start: string, end: string, today: string = riyadhDate(new Date())) {
  const to = end ? end.slice(0, 10) : today;
  const earliest = back(to, MAX_PERIOD_DAYS);
  const from = start && start.slice(0, 10) > earliest ? start.slice(0, 10) : earliest;
  return { from, to };
}

/** A period's readings from the database (public.report_money_readings). */
export function usePeriodReadings(from: string, to: string) {
  return useQuery({ queryKey: ['report_money_readings', from, to], staleTime: 60_000, queryFn: () => loadMoneyReadings(from, to) });
}
