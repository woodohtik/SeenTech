// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import { QuickReplies, TourReplies } from './QuickReplies';

afterEach(cleanup);

// seen-assistant-salem-chat-task.md, items 7 and 9: the suggestions as small buttons that
// send themselves, and the guided tour's offer as buttons under Salem's bubble.
describe('quick replies', () => {
  it('chips: each press sends its words', () => {
    const onAsk = vi.fn();
    render(<QuickReplies variant="chips" items={[{ key: 'a', label: 'كم بعنا اليوم؟', onClick: () => onAsk('كم بعنا اليوم؟') }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'كم بعنا اليوم؟' }));
    expect(onAsk).toHaveBeenCalledWith('كم بعنا اليوم؟');
  });

  it('«وريني وين» runs the same guided tour as today\'s card', () => {
    const onStartTour = vi.fn();
    render(<TourReplies topic="customers_add" action="offer" onStartTour={onStartTour} />);
    expect(screen.getByRole('group', { name: 'ai.guided_tour_question' })).toHaveAttribute('data-quick-replies', 'buttons');
    fireEvent.click(screen.getByRole('button', { name: 'ai.guided_tour_yes' }));
    expect(onStartTour).toHaveBeenCalledWith('customers_add');
    expect(screen.getByRole('status')).toHaveTextContent('ai.guided_tour_starting');
  });

  it('«لا، تمام» puts the offer away', () => {
    const onStartTour = vi.fn();
    render(<TourReplies topic="customers_add" action="offer" onStartTour={onStartTour} />);
    fireEvent.click(screen.getByRole('button', { name: 'ai.guided_tour_no' }));
    expect(screen.queryByRole('button', { name: 'ai.guided_tour_yes' })).toBeNull();
    expect(onStartTour).not.toHaveBeenCalled();
  });

  it('a tour already started in words: «يلا، تابعني…», no buttons', () => {
    render(<TourReplies topic="customers_add" action="start" onStartTour={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('ai.guided_tour_starting');
  });
});
