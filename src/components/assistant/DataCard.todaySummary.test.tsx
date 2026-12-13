// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// seen-assistant-speed-task.md, phase 3 item 5: «ملخص اليوم» (getTodaySummary)
// shows as the cards of its parts -- the same cards each tool shows alone.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }),
}));
vi.mock('react-router-dom', () => ({ Link: ({ children }: any) => <a>{children}</a>, useNavigate: () => () => {} }));

import { ToolResultCard } from './DataCard';

afterEach(cleanup);

const access = { isAdmin: true, can: () => true };
const props = { access, onNavigate: () => {}, onStartTour: () => {} };

describe('the «ملخص اليوم» card', () => {
  it('shows one card per part, a refused part as refused', () => {
    render(<ToolResultCard {...props} name="getTodaySummary" result={{
      date: '2026-12-13',
      parts: [
        { name: 'getSalesSummary', result: { totalSales: 500, invoiceCount: 3, appliedStartDate: '2026-12-13', appliedEndDate: '2026-12-13' } },
        { name: 'getPendingOrders', result: { count: 0, orders: [] } },
        { name: 'getLowStockAlerts', result: { denied: true, message: 'غير متاحة لدورك' } },
      ],
      failedParts: [],
    }} />);
    expect(screen.getByText('ai.card.sales_summary')).toBeTruthy();
    expect(screen.getByText('ai.card_no_pending_orders')).toBeTruthy();
    expect(screen.getByText('غير متاحة لدورك')).toBeTruthy();
  });

  it('shows nothing when no part came back', () => {
    const { container } = render(<ToolResultCard {...props} name="getTodaySummary" result={{ parts: [], failedParts: ['getSalesSummary'] }} />);
    expect(container.textContent).toBe('');
  });
});
