import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getAuthHeader } from '../../assistant/useAssistantStatus';

/* seen-assistant-admin-task.md, phase 4: the «ما رد عليها» list and the taught answers, from the server's
   super-admin routes. The questions arrive hidden (phones, emails, numbers of 4 digits or more). */
export const REASONS = ['cant_do', 'no_data', 'no_explain', 'not_understood', 'technical', 'outside'] as const;
export const STATUSES = ['new', 'working', 'solved', 'ignored'] as const;
export type Reason = (typeof REASONS)[number];
export type Status = (typeof STATUSES)[number];

export interface Example { question: string | null; reply: string | null; page: string | null; channel: 'app' | 'whatsapp'; input: 'text' | 'voice'; reason: Reason; at: string }
export interface Topic {
  id: string; topic: string; reason: Reason; status: Status; asked: number; came_back: boolean;
  first_at: string; last_at: string; shops: number; examples: Example[];
}
export interface Answer { id: string; topic_id: string | null; question: string; answer: string; created_by: string | null; updated_at: string }

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...(await getAuthHeader()), ...(init?.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || body.error || `HTTP ${res.status}`);
  return body as T;
}

export const UNANSWERED_KEY = ['assistant-unanswered'] as const;
export const ANSWERS_KEY = ['assistant-answers'] as const;

/** The list, shared by the tab and its count on the tab's button. */
export function useUnanswered() {
  return useQuery({
    queryKey: UNANSWERED_KEY,
    queryFn: () => call<{ new_count: number; topics: Topic[] }>('/api/super-admin/assistant-unanswered'),
    staleTime: 60_000,
  });
}

export function useAnswers() {
  return useQuery({ queryKey: ANSWERS_KEY, queryFn: () => call<{ items: Answer[]; max: number; tokens: number }>('/api/super-admin/assistant-answers') });
}

/** Every change, then both lists read again. */
export function useUnansweredActions() {
  const qc = useQueryClient();
  const after = async <T,>(p: Promise<T>) => {
    const out = await p;
    await Promise.all([qc.invalidateQueries({ queryKey: UNANSWERED_KEY }), qc.invalidateQueries({ queryKey: ANSWERS_KEY })]);
    return out;
  };
  const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });
  return {
    setStatus: (id: string, status: Status) => after(call(`/api/super-admin/assistant-unanswered/${id}`, json('PATCH', { status }))),
    merge: (from: string, into: string) => after(call('/api/super-admin/assistant-unanswered/merge', json('POST', { from, into }))),
    teach: (topicId: string | null, question: string, answer: string) => after(call('/api/super-admin/assistant-answers', json('POST', { topicId, question, answer }))),
    editAnswer: (id: string, question: string, answer: string) => after(call(`/api/super-admin/assistant-answers/${id}`, json('PUT', { question, answer }))),
    deleteAnswer: (id: string) => after(call(`/api/super-admin/assistant-answers/${id}`, { method: 'DELETE' })),
    fromRating: (feedbackId: string, reason: Reason, topic: string) =>
      after(call(`/api/super-admin/assistant-feedback/${feedbackId}/unanswered`, json('POST', { reason, topic }))),
  };
}

/** «انسخها كمهمة»: the topic, its count, its reason and its examples, as plain text (phase 4 item 9). */
export function topicAsTask(topic: Topic, t: (k: string, o?: Record<string, unknown>) => string): string {
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.unanswered.${key}`, o);
  const examples = topic.examples.filter((e) => e.question).slice(0, 5).map((e) => `- ${e.question}`);
  return [
    k('task.title', { topic: topic.topic }),
    k('task.count', { n: topic.asked, shops: topic.shops }),
    k('task.reason', { reason: k(`reasons.${topic.reason}`) }),
    ...(examples.length ? [k('task.examples'), ...examples] : []),
  ].join('\n');
}
