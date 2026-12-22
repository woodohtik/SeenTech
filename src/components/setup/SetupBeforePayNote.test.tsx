// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
afterEach(cleanup);

const state = { setupPending: true };
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../hooks/useSetupState', () => ({ useSetupState: () => ({ setupPending: state.setupPending }) }));

import SetupBeforePayNote from './SetupBeforePayNote';

describe('SetupBeforePayNote (seen-trial-skip-setup-task.md, question 7)', () => {
  it('setup unfinished: says the setup comes after subscribing', () => {
    state.setupPending = true;
    render(<SetupBeforePayNote />);
    expect(screen.getByText('setup_pending.before_pay')).toBeTruthy();
  });

  it('setup finished: nothing', () => {
    state.setupPending = false;
    const { container } = render(<SetupBeforePayNote />);
    expect(container.textContent).toBe('');
  });
});
