import { useQuery } from '@tanstack/react-query';
import { loadMoneyReadings, riyadhDate } from '../home/moneyReadings';

/**
 * The reports page's period (seen-reports-by-role-study.md, phase 5d): its
 * «من / إلى» as Riyadh days; no start is from the beginning, no end is today.
 */
export function periodOf(start: string, end: string, today: string = riyadhDate(new Date())) {
  return { from: start ? start.slice(0, 10) : '2000-01-01', to: end ? end.slice(0, 10) : today };
}

/** A period's readings from the database (public.report_money_readings). */
export function usePeriodReadings(from: string, to: string) {
  return useQuery({ queryKey: ['report_money_readings', from, to], staleTime: 60_000, queryFn: () => loadMoneyReadings(from, to) });
}
