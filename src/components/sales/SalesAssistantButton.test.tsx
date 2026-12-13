// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SalesAssistantButton from './SalesAssistantButton';
import { AssistantControlContext } from '../assistant/AssistantControlContext';
import { setPosCartOnScreen } from '../../lib/posCartOnScreen';

// seen-assistant-button-sales-side-task.md, phase 2: with the cart on screen, «المساعد» sits at the
// end of the tab bar (the left, in Arabic) and opens the same panel.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const setOpen = vi.fn();
const renderWith = (available: boolean, open = false) => render(
  <AssistantControlContext.Provider value={{ open, setOpen, available }}>
    <SalesAssistantButton />
  </AssistantControlContext.Provider>,
);

beforeEach(() => { setOpen.mockClear(); act(() => setPosCartOnScreen(false)); });
afterEach(cleanup);

describe('SalesAssistantButton', () => {
  it('not there without the cart on screen (the floating button is)', () => {
    renderWith(true);
    expect(screen.queryByRole('button', { name: 'ai.short_name' })).toBeNull();
  });

  it('there with the cart on screen, and it opens the assistant', () => {
    act(() => setPosCartOnScreen(true));
    renderWith(true);
    const button = screen.getByRole('button', { name: 'ai.short_name' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-controls')).toBe('seen-assistant-panel');
    fireEvent.click(button);
    expect(setOpen).toHaveBeenCalledWith(true);
  });

  it('not there when the assistant is not on for this shop or person', () => {
    act(() => setPosCartOnScreen(true));
    renderWith(false);
    expect(screen.queryByRole('button', { name: 'ai.short_name' })).toBeNull();
  });

  it('its word «المساعد» from 1024px of content (1280px with the sidebar open), the icon alone below', () => {
    act(() => setPosCartOnScreen(true));
    renderWith(true);
    const word = screen.getByText('ai.short_name');
    expect(word.className).toContain('hidden');
    expect(word.className).toContain('main-1024:inline');
  });
});
