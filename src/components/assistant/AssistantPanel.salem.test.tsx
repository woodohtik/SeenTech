// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: unknown) => (o && typeof o === 'object' ? `${k}:${Object.values(o as Record<string, unknown>).join(',')}` : k),
    i18n: { language: 'ar' },
  }),
}));
vi.mock('../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn(async () => true) }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: vi.fn() }) }));
// The file inputs read the shop's data; here only the plus and the camera (seen-salem-employee-task.md, phase 2).
vi.mock('./inventory/AttachInputs', () => ({ AttachInputs: () => null }));

import { AssistantPanel, type AssistantPanelProps } from './AssistantPanel';

// seen-assistant-salem-chat-task.md, items 2, 12 and 15: the header's picture and name are
// one button that opens Salem's profile, back returns to the same conversation; on a phone
// the chat is the whole screen, and its arrow and the phone's own back close it.

let wide = true;
beforeEach(() => {
  wide = true;
  window.matchMedia = ((query: string) => ({
    matches: query.includes('min-width: 1024px') ? wide : false,
    media: query, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);
Element.prototype.scrollIntoView = vi.fn();

const props = (over: Partial<AssistantPanelProps> = {}): AssistantPanelProps => ({
  mode: 'docked', onClose: vi.fn(), expanded: false, onToggleExpanded: vi.fn(), userName: 'نعمان', pathname: '/dashboard',
  access: { isAdmin: true, can: () => true },
  messages: [{ role: 'user', content: 'كم بعنا اليوم؟', at: Date.now() }, { role: 'assistant', id: 'r1', content: 'بعتوا اليوم 2,340 ريال.', at: Date.now() }],
  isSending: false, progress: null, notice: null, announcement: '', input: '', onInputChange: vi.fn(), onSend: vi.fn(), onStop: vi.fn(),
  onRetry: vi.fn(), onStartTour: vi.fn(), remainingToday: 18, onRate: async () => true, onCloseRating: vi.fn(),
  conversationId: 'c1', onDeleteConversation: vi.fn(async () => {}),
  ...over,
});
const draw = (p: AssistantPanelProps) => render(<MemoryRouter><AssistantPanel {...p} /></MemoryRouter>);

describe('Salem\'s header and profile', () => {
  it('the header: Salem, «متصل», and «يكتب…» while he answers', () => {
    const { rerender } = draw(props());
    const who = screen.getByRole('button', { name: 'ai.profile_open' });
    expect(who).toHaveTextContent('ai.name');
    expect(who).toHaveTextContent('ai.status_idle');
    rerender(<MemoryRouter><AssistantPanel {...props({ isSending: true, progress: { tool: null } })} /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'ai.profile_open' })).toHaveTextContent('ai.thinking');
  });

  it('the picture or the name opens the profile; back returns to the same conversation and to the button', () => {
    draw(props());
    fireEvent.click(screen.getByRole('button', { name: 'ai.profile_open' }));
    expect(screen.getByRole('heading', { name: 'ai.name' })).toHaveFocus();
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ai.profile_back' }));
    expect(screen.getByText('بعتوا اليوم 2,340 ريال.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ai.profile_open' })).toHaveFocus();
  });

  // seen-salem-employee-task.md, phase 2: one conversation that goes on -- no «جديدة» and no past conversations;
  // «بحث» opens the search in the chat.
  it('the profile: search, no «جديدة» and no past conversations', () => {
    draw(props());
    fireEvent.click(screen.getByRole('button', { name: 'ai.profile_open' }));
    expect(screen.queryByRole('button', { name: 'ai.profile_new' })).toBeNull();
    expect(screen.queryByRole('button', { name: /ai.history_title/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ai.search_chat' }));
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });
});

describe('Salem on a phone', () => {
  it('the whole screen, not a sheet from the bottom; the arrow closes it', () => {
    wide = false;
    const p = props({ mode: 'sheet' });
    draw(p);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('data-full-screen');
    expect(dialog.className).toContain('h-[100dvh]');
    expect(dialog.className).not.toContain('h-[92dvh]');
    expect(screen.queryByRole('button', { name: 'ai.close' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ai.back' }));
    expect(p.onClose).toHaveBeenCalled();
  });

  it('the phone\'s own back button closes it', () => {
    wide = false;
    const p = props({ mode: 'sheet' });
    draw(p);
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(p.onClose).toHaveBeenCalled();
  });

  it('closed another way (a guided tour, a link), it takes its history step with it', async () => {
    wide = false;
    window.history.replaceState({ page: 'home' }, '');
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const { unmount } = draw(props({ mode: 'sheet' }));
    expect(window.history.state).toMatchObject({ page: 'home', salemChat: true });
    unmount();
    await new Promise((r) => setTimeout(r, 0));
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  it('closed by its own arrow: one step back, not two', async () => {
    wide = false;
    window.history.replaceState({ page: 'home' }, '');
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const p = props({ mode: 'sheet' });
    const { unmount } = draw(p);
    fireEvent.click(screen.getByRole('button', { name: 'ai.back' }));
    unmount();
    await new Promise((r) => setTimeout(r, 0));
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  it('on a computer: beside the page, with ×', () => {
    draw(props());
    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-full-screen');
    expect(screen.getByRole('button', { name: 'ai.close' })).toBeInTheDocument();
  });
});

describe('the plus and the camera (seen-salem-employee-task.md, phase 2)', () => {
  it('shown only to someone with inventory.create', () => {
    const onSendAttachment = vi.fn();
    const { unmount } = draw(props({ onSendAttachment, access: { isAdmin: false, can: (p) => p === 'inventory.create' } }));
    expect(screen.getByRole('button', { name: 'ai.attach' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ai.camera' })).toBeInTheDocument();
    unmount();
    draw(props({ onSendAttachment, access: { isAdmin: true, can: () => false } }));
    expect(screen.queryByRole('button', { name: 'ai.attach' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'ai.camera' })).toBeNull();
  });

  it('the new pattern behind the messages and the box', () => {
    draw(props());
    const wall = document.querySelector<HTMLElement>('[data-salem-wall]')!;
    expect(wall.style.getPropertyValue('--sc-wall-size')).toBe('420px');
  });
});
