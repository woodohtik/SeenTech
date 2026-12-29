import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getAuthHeader } from '../../assistant/useAssistantStatus';
import { localDateISO } from '../../../utils/localDate';
import type { UsageRow, Price, Shop, MessageDay, MonthSoFar, Last30 } from './analyticsMath';

/* seen-assistant-admin-task.md, phase 2: what the assistant centre reads (one call) and writes, through the
   super admin's routes (routes/assistantAnalytics.ts). */

export interface Analytics {
  today: string;
  measured_from: string | null;
  rows: UsageRow[];
  messages: MessageDay[];
  latency: { n: number; first_p50: number | null; first_p95: number | null; total_p50: number | null; total_p95: number | null };
  feedback: { up: number; down: number };
  tools: { name: string; calls: number; denied: number }[];
  drafts: { offered: number; saved: number; cancelled: number };
  shops: Shop[];
  prices: Price[];
  monthly: { month: string; provider: string; cost_usd: number; unpriced_calls: number; bill_usd: number | null }[];
  last30: Last30;
  month: MonthSoFar;
  settings: { usd_to_sar: number; daily_message_limit: number; active_provider: string; active_model: string };
}

/** Today in Riyadh: the day's totals are Riyadh days. */
export const riyadhToday = () => localDateISO(new Date(), 'Asia/Riyadh');

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...(await getAuthHeader()), ...(init?.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || body.code || `HTTP ${res.status}`), { status: res.status, code: body.code });
  return body as T;
}

const KEY = 'assistant-analytics';

export function useAssistantAnalytics(from: string, to: string, tenant: string | null, enabled = true) {
  return useQuery({
    queryKey: [KEY, from, to, tenant ?? 'all'],
    enabled,
    staleTime: 60_000,
    queryFn: () => call<Analytics>(`/api/super-admin/assistant-analytics?from=${from}&to=${to}${tenant ? `&tenant=${tenant}` : ''}`),
  });
}

export function useRefreshAnalytics() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: [KEY] });
}

export interface NewPrice {
  provider: string; model: string; effectiveFrom: string; inputUsd: number; cachedUsd: number | null; audioUsd: number | null; outputUsd: number; source?: string;
}
export const addPrice = (p: NewPrice) => call('/api/super-admin/assistant-prices', { method: 'POST', body: JSON.stringify(p) });
export const saveBill = (month: string, provider: string, amountUsd: number) =>
  call('/api/super-admin/assistant-bills', { method: 'PUT', body: JSON.stringify({ month, provider, amountUsd }) });
export const saveRate = (usdToSar: number) => call('/api/super-admin/assistant-rate', { method: 'PUT', body: JSON.stringify({ usdToSar }) });

/** What every tab of the centre is given: the period's numbers and the filter they were read with. */
export interface TabProps { data: Analytics; from: string; to: string; tenant: string | null }
