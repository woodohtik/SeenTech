// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

// seen-assistant-admin-task.md, phase 4 item 8: the taught answers in the settings -- how many, the tokens they add
// to every message, edited in place, deleted only after «تحذف الجواب؟».
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k) }),
}));
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
let answer = true;
vi.mock('../../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm: async () => answer }) }));
const actions = { editAnswer: vi.fn(async () => ({})), deleteAnswer: vi.fn(async () => ({})) };
vi.mock('./unansweredData', () => ({
  useAnswers: () => ({ data: { items: [{ id: 'a1', topic_id: null, question: 'كيف أعدل الفاتورة؟', answer: 'من المبيعات.', created_by: null, updated_at: '' }], max: 50, tokens: 31 } }),
  useUnansweredActions: () => actions,
}));
const { default: AnswersCard } = await import('./AnswersCard');
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('the taught answers', () => {
  it('how many of 50, and the tokens they add', () => {
    render(<AnswersCard />);
    expect(screen.getByText('saas.assistant_centre.answers.summary {"n":1,"max":50,"tokens":31}')).toBeTruthy();
  });

  it('edited in place', async () => {
    render(<AnswersCard />);
    fireEvent.click(screen.getByRole('button', { name: /answers.edit/ }));
    fireEvent.change(screen.getByLabelText('saas.assistant_centre.answers.answer'), { target: { value: 'من المبيعات افتحها واضغط تعديل.' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'saas.assistant_centre.answers.save' })); });
    expect(actions.editAnswer).toHaveBeenCalledWith('a1', 'كيف أعدل الفاتورة؟', 'من المبيعات افتحها واضغط تعديل.');
  });

  it('deleted only after yes', async () => {
    answer = false;
    render(<AnswersCard />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /answers.delete/ })); });
    expect(actions.deleteAnswer).not.toHaveBeenCalled();
    answer = true;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /answers.delete/ })); });
    expect(actions.deleteAnswer).toHaveBeenCalledWith('a1');
  });
});
