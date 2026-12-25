// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import CelebrationCard, { CELEBRATION_MS } from './CelebrationCard';

const reduce = (on: boolean) => {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: on && q.includes('reduce'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
};

describe('CelebrationCard (seen-first-time-celebrations-task.md, question 2)', () => {
  beforeEach(() => { vi.useFakeTimers(); reduce(false); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('the title, the line, the next step, «لاحقاً» and ×; not a dialog that locks the page', () => {
    const onAct = vi.fn();
    render(<CelebrationCard milestone="first_customer" action={{ labelKey: 'celebrate.act.new_order', to: '/orders/new' }} onAct={onAct} onClose={vi.fn()} />);
    const card = screen.getByRole('status');
    expect(card.getAttribute('data-celebration')).toBe('first_customer');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('celebrate.first_customer.title')).toBeTruthy();
    expect(screen.getByText('celebrate.first_customer.line')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'celebrate.later' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'celebrate.close' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'celebrate.act.new_order' }));
    expect(onAct).toHaveBeenCalledWith('/orders/new');
  });

  it('no next step: no button for it', () => {
    render(<CelebrationCard milestone="first_payment" action={null} onAct={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('goes by itself after 8 seconds', () => {
    const onClose = vi.fn();
    render(<CelebrationCard milestone="first_order" action={null} onAct={vi.fn()} onClose={onClose} />);
    expect(CELEBRATION_MS).toBe(8000);
    act(() => { vi.advanceTimersByTime(7999); });
    expect(onClose).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays while the pointer is on it, then counts again', () => {
    const onClose = vi.fn();
    render(<CelebrationCard milestone="first_order" action={null} onAct={vi.fn()} onClose={onClose} />);
    const card = screen.getByRole('status');
    act(() => { vi.advanceTimersByTime(5000); });
    fireEvent.mouseEnter(card);
    act(() => { vi.advanceTimersByTime(20000); });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseLeave(card);
    act(() => { vi.advanceTimersByTime(8000); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('× and «لاحقاً» close it', () => {
    const onClose = vi.fn();
    render(<CelebrationCard milestone="first_order" action={null} onAct={vi.fn()} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'celebrate.close' }));
    fireEvent.click(screen.getByRole('button', { name: 'celebrate.later' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('confetti and movement; none with «حركة أقل» (question 7)', () => {
    render(<CelebrationCard milestone="first_order" action={null} onAct={vi.fn()} onClose={vi.fn()} />);
    expect(document.querySelectorAll('[data-confetti]').length).toBeGreaterThan(0);
    expect(screen.getByRole('status').className).toContain('seen-enter-rise');
    cleanup();
    reduce(true);
    render(<CelebrationCard milestone="first_order" action={null} onAct={vi.fn()} onClose={vi.fn()} />);
    expect(document.querySelectorAll('[data-confetti]').length).toBe(0);
    expect(screen.getByRole('status').className).not.toContain('seen-enter-rise');
  });
});
