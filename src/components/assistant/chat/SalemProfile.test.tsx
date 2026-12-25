// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: unknown) => (o && typeof o === 'object' ? `${k}:${Object.values(o as Record<string, unknown>).join(',')}` : k),
    i18n: { language: 'ar' },
  }),
}));
const confirm = vi.hoisted(() => vi.fn());
vi.mock('../../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm }) }));

import { SalemProfile, type SalemProfileProps } from './SalemProfile';

afterEach(() => { cleanup(); confirm.mockReset(); });

// seen-assistant-salem-chat-task.md, item 15: Salem's profile -- the three buttons, the
// short note, «المحادثات السابقة» with its count, the three rows, and «مسح المحادثة»
// with the same confirmation as «المحادثات السابقة».
const props = (over: Partial<SalemProfileProps> = {}): SalemProfileProps => ({
  conversationId: 'c1', conversationTitle: 'كم بعنا اليوم؟', hasMessages: true, remainingToday: 18,
  onBack: vi.fn(), onNewConversation: vi.fn(), onShowHistory: vi.fn(),
  onListConversations: vi.fn(async () => [{ id: 'a', title: 'أ', updatedAt: '' }, { id: 'b', title: 'ب', updatedAt: '' }, { id: 'c', title: 'ج', updatedAt: '' }]),
  onDeleteConversation: vi.fn(async () => {}),
  ...over,
});

describe('Salem\'s profile', () => {
  it('opens on «سالم»: the heading takes the focus, the subtitle under it', () => {
    render(<SalemProfile {...props()} />);
    const heading = screen.getByRole('heading', { name: 'ai.name' });
    expect(heading).toHaveFocus();
    expect(screen.getByText('ai.profile_subtitle')).toBeInTheDocument();
    expect(screen.getByText('ai.profile_about')).toBeInTheDocument();
  });

  it('the three buttons: back to the chat, a new one, the past conversations', () => {
    const p = props();
    render(<SalemProfile {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'ai.profile_chat' }));
    expect(p.onBack).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'ai.profile_new' }));
    expect(p.onNewConversation).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'ai.profile_history' }));
    expect(p.onShowHistory).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'ai.profile_back' }));
    expect(p.onBack).toHaveBeenCalledTimes(2);
  });

  it('«المحادثات السابقة» with their count opens the list', async () => {
    const p = props();
    render(<SalemProfile {...p} />);
    const row = screen.getByRole('button', { name: /ai\.history_title/ });
    await waitFor(() => expect(row).toHaveTextContent('3'));
    fireEvent.click(row);
    expect(p.onShowHistory).toHaveBeenCalled();
  });

  it('the rows: own shop only, an AI not a person, and today\'s messages from remainingToday', () => {
    const { rerender } = render(<SalemProfile {...props()} />);
    expect(screen.getByText('ai.profile_own_shop')).toBeInTheDocument();
    expect(screen.getByText('ai.profile_ai')).toBeInTheDocument();
    expect(screen.getByText('ai.profile_remaining:18')).toBeInTheDocument();
    rerender(<SalemProfile {...props({ remainingToday: null })} />);
    expect(screen.queryByText('ai.profile_today')).toBeNull();
  });

  it('«مسح المحادثة» asks first, deletes the open conversation, and opens a new one', async () => {
    confirm.mockResolvedValue(true);
    const p = props();
    render(<SalemProfile {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'ai.profile_clear' }));
    await waitFor(() => expect(p.onDeleteConversation).toHaveBeenCalledWith('c1'));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({
      title: 'ai.history_delete_title', description: 'ai.history_delete_confirm:كم بعنا اليوم؟', confirmLabel: 'ai.history_delete', danger: true,
    }));
    await waitFor(() => expect(p.onBack).toHaveBeenCalled());
  });

  it('«مسح المحادثة»: nothing deleted when the confirmation is refused', async () => {
    confirm.mockResolvedValue(false);
    const p = props();
    render(<SalemProfile {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'ai.profile_clear' }));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(p.onDeleteConversation).not.toHaveBeenCalled();
  });

  it('«مسح المحادثة» is not there for an empty conversation', () => {
    render(<SalemProfile {...props({ hasMessages: false })} />);
    expect(screen.queryByRole('button', { name: 'ai.profile_clear' })).toBeNull();
  });

  it('the profile\'s sizes (item 15): 120px picture, cards with 16px corners', () => {
    const { container } = render(<SalemProfile {...props()} />);
    expect(container.querySelector('[data-salem-avatar]')).toHaveStyle({ width: '120px', height: '120px' });
    const cards = container.querySelectorAll('[data-profile-card]');
    expect(cards.length).toBeGreaterThanOrEqual(4);
    cards.forEach((c) => expect(c.className).toContain('rounded-[16px]'));
  });
});
