// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Topic } from './unansweredData';

// seen-assistant-admin-task.md, phase 4: the «ما رد عليها» tab -- the new topics first, a status, a merge,
// «علّمه الجواب» for explanations only, «انسخها كمهمة»; and a «not helpful» rating moved to it.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'ar' } }),
}));
const success = vi.fn();
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ success, error: vi.fn() }) }));
vi.mock('../../ui/SmartSelect', () => ({
  SmartSelect: ({ label, value, onChange, options }: { label?: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) => (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="" />
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  ),
}));
const actions = { setStatus: vi.fn(async () => ({})), merge: vi.fn(async () => ({})), teach: vi.fn(async () => ({})), fromRating: vi.fn(async () => ({})) };
const topic = (p: Partial<Topic>): Topic => ({ id: 'x', topic: 'موضوع', reason: 'no_explain', status: 'new', asked: 1, came_back: false,
  first_at: '2026-12-28T08:00:00Z', last_at: '2026-12-29T08:00:00Z', shops: 1, examples: [], ...p });
const TOPICS = [
  topic({ id: 'a', topic: 'تعديل الفاتورة', asked: 5, shops: 3, came_back: true,
    examples: [{ question: 'كيف أعدّل فاتورة [رقم]؟', reply: 'هذي ما عندي خبر عنها', page: 'sales', channel: 'app', input: 'text', reason: 'no_explain', at: '2026-12-29T08:00:00Z' }] }),
  topic({ id: 'b', topic: 'خطأ تقني: getSalesSummary', reason: 'technical' }),
  topic({ id: 'c', topic: 'ربط المتجر', reason: 'cant_do', status: 'solved' }),
];
vi.mock('./unansweredData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./unansweredData')>()),
  useUnanswered: () => ({ data: { new_count: 2, topics: TOPICS }, isLoading: false, isError: false, refetch: vi.fn() }),
  useUnansweredActions: () => actions,
}));

const { default: UnansweredTab } = await import('./UnansweredTab');
const { default: MoveToUnanswered } = await import('./MoveToUnanswered');
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const card = (id: string) => document.querySelector(`[data-topic="${id}"]`) as HTMLElement;

describe('«ما رد عليها»', () => {
  it('opens on the new topics, each with its count, reason and «back after the fix»', () => {
    render(<UnansweredTab />);
    expect(screen.getByRole('button', { name: 'saas.assistant_centre.unanswered.status.new (2)' }).getAttribute('aria-pressed')).toBe('true');
    expect(card('a')).toBeTruthy();
    expect(card('b')).toBeTruthy();
    expect(card('c')).toBeNull();
    expect(within(card('a')).getByText(/"n":5,"shops":3/)).toBeTruthy();
    expect(within(card('a')).getByText('saas.assistant_centre.unanswered.came_back')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'saas.assistant_centre.unanswered.all (3)' }));
    expect(card('c')).toBeTruthy();
  });

  it('«علّمه الجواب» only for explanations; saved with the example question', async () => {
    render(<UnansweredTab />);
    expect(within(card('b')).queryByRole('button', { name: /teach/ })).toBeNull();
    fireEvent.click(within(card('a')).getByRole('button', { name: /unanswered.teach$/ }));
    const answer = within(card('a')).getByLabelText(/teach_answer/);
    fireEvent.change(answer, { target: { value: 'من المبيعات افتح الفاتورة واضغط تعديل.' } });
    await act(async () => { fireEvent.click(within(card('a')).getByRole('button', { name: 'saas.assistant_centre.unanswered.teach_save' })); });
    expect(actions.teach).toHaveBeenCalledWith('a', 'كيف أعدّل فاتورة [رقم]؟', 'من المبيعات افتح الفاتورة واضغط تعديل.');
    expect(success).toHaveBeenCalledWith('saas.assistant_centre.unanswered.taught');
  });

  it('a status, and a merge into another topic', async () => {
    render(<UnansweredTab />);
    await act(async () => { fireEvent.change(within(card('b')).getByLabelText('saas.assistant_centre.unanswered.status_label'), { target: { value: 'working' } }); });
    expect(actions.setStatus).toHaveBeenCalledWith('b', 'working');
    fireEvent.change(within(card('b')).getByLabelText('saas.assistant_centre.unanswered.merge_into'), { target: { value: 'a' } });
    await act(async () => { fireEvent.click(within(card('b')).getByRole('button', { name: 'saas.assistant_centre.unanswered.merge' })); });
    expect(actions.merge).toHaveBeenCalledWith('b', 'a');
  });

  it('«انسخها كمهمة»: the topic, count, reason and examples on the clipboard', async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    render(<UnansweredTab />);
    await act(async () => { fireEvent.click(within(card('a')).getByRole('button', { name: 'saas.assistant_centre.unanswered.copy_task' })); });
    const text = (writeText.mock.calls[0] as unknown as [string])[0];
    expect(text).toContain('"topic":"تعديل الفاتورة"');
    expect(text).toContain('"n":5');
    expect(text).toContain('- كيف أعدّل فاتورة [رقم]؟');
  });
});

describe('a «not helpful» rating moved to the list', () => {
  it('with a reason and a topic, then says it moved', async () => {
    render(<MoveToUnanswered feedbackId="f1" />);
    fireEvent.click(screen.getByRole('button', { name: 'saas.assistant_centre.unanswered.move' }));
    fireEvent.change(screen.getByLabelText('saas.assistant_centre.unanswered.reason_label'), { target: { value: 'no_data' } });
    fireEvent.change(screen.getByLabelText(/topic_label/), { target: { value: 'تقرير الفروع' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'saas.assistant_centre.unanswered.move_save' })); });
    expect(actions.fromRating).toHaveBeenCalledWith('f1', 'no_data', 'تقرير الفروع');
    expect(screen.getByText('saas.assistant_centre.unanswered.moved')).toBeTruthy();
  });
});
