// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('./assistant/useAssistantStatus', () => ({
  useAssistantStatus: () => ({ isEnabled: true, optedIn: true, canOptIn: true, remaining: 10, refresh: () => {} }),
  showsAssistantLauncher: () => true,
}));
vi.mock('./assistant/useAssistantChat', () => ({
  useAssistantChat: () => ({ messages: [], isSending: false, sendMessage: () => false, cardFlow: { addLocal: () => undefined } }),
}));
vi.mock('./assistant/AssistantPanel', () => ({ AssistantPanel: () => null }));

import SeenAIFab from './SeenAIFab';
import { SALEM_FACE_SMALL } from './assistant/chat/SalemAvatar';

afterEach(cleanup);

const renderFab = (onOpenChange = vi.fn()) => {
  render(
    <MemoryRouter>
      <SeenAIFab mode="docked" open={false} onOpenChange={onOpenChange} expanded={false} onToggleExpanded={() => {}} />
    </MemoryRouter>,
  );
  return onOpenChange;
};

describe('the launcher is Salem\'s face (seen-salem-face-button-task.md)', () => {
  it('a screen reader hears «اسأل سالم، المساعد الذكي»; the tour still finds it', () => {
    renderFab();
    const button = screen.getByRole('button', { name: 'ai.launcher_label' });
    expect(button.id).toBe('tour-ai-fab');
    expect(button.getAttribute('data-tour')).toBe('ai-fab');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('a 64px circle with a white 3px edge, the small face inside, rising only for those who did not ask for less motion', () => {
    renderFab();
    const button = screen.getByRole('button', { name: 'ai.launcher_label' });
    expect(button.className).toContain('size-16');
    expect(button.className).toContain('border-[3px] border-white');
    expect(button.className).toContain('hover:-translate-y-[3px]');
    expect(button.className).toContain('motion-reduce:hover:translate-y-0');
    expect(button.querySelector('img')?.getAttribute('src')).toBe(SALEM_FACE_SMALL);
  });

  it('«اسأل سالم» is there for hover and keyboard focus, not read twice', () => {
    renderFab();
    const tip = document.querySelector('[data-salem-tip]')!;
    expect(tip.textContent).toBe('ai.launcher');
    expect(tip.getAttribute('aria-hidden')).toBe('true');
    expect(tip.className).toContain('group-hover:opacity-100');
    expect(tip.className).toContain('group-focus-visible:opacity-100');
  });

  it('it opens the assistant', () => {
    const onOpenChange = renderFab();
    fireEvent.click(screen.getByRole('button', { name: 'ai.launcher_label' }));
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });
});
