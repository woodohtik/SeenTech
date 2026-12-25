// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

afterEach(cleanup);
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ modules: ['orders'] }) }));

const item = { id: 'customers', route: '/customers', icon: 'UserPlus' };
let state = { customers: false };
vi.mock('../hooks/useSetupChecklist', () => ({
  useSetupChecklist: () => ({
    completion: state, visibleItems: [item], activeItem: item,
    completedCount: state.customers ? 1 : 0, totalCount: 2, isComplete: false, loading: false,
  }),
}));
vi.mock('../config/tourSteps', () => ({ tourChecklist: () => [item, { id: 'orders', route: '/orders/new', icon: 'Scissors' }] }));

import SetupChecklistBar from './SetupChecklistBar';

describe('SetupChecklistBar (seen-first-time-celebrations-task.md, question 8)', () => {
  it('a step done: no «تمت الخطوة» window any more (the «مبروك» card says it); the bar stays', () => {
    state = { customers: false };
    const view = render(<MemoryRouter><SetupChecklistBar tenantId="t-1" hasPermission={() => true} /></MemoryRouter>);
    state = { customers: true };
    view.rerender(<MemoryRouter><SetupChecklistBar tenantId="t-1" hasPermission={() => true} /></MemoryRouter>);
    expect(screen.queryByText('setup_bar.step_done_title')).toBeNull();
    expect(screen.getByText('setup_bar.title', { exact: false })).toBeTruthy();
  });
});
