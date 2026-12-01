// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleButton, resetGoogleButtonForTests } from './GoogleButton';

// seen-splash-pickers-style-groups-google-signup-task.md, phase 5: one
// Google button for signing in and signing up -- Google is set up once, the
// script loaded once, the button in the screen's language.
const initialize = vi.fn();
const renderButton = vi.fn();

beforeEach(() => {
  resetGoogleButtonForTests();
  initialize.mockClear(); renderButton.mockClear();
  (window as any).google = { accounts: { id: { initialize, renderButton } } };
});
afterEach(() => { cleanup(); delete (window as any).google; document.getElementById('google-identity-script')?.remove(); });

describe('GoogleButton', () => {
  it('draws Google\'s button with its text and the screen\'s language', () => {
    render(<GoogleButton clientId="cid" text="signup_with" locale="ar" onCredential={() => {}} />);
    expect(renderButton).toHaveBeenCalledTimes(1);
    expect(renderButton.mock.calls[0][1]).toMatchObject({ text: 'signup_with', locale: 'ar', size: 'large' });
  });

  it('sign-in then sign-up: Google is set up once, and the credential reaches the one showing now', () => {
    const first = vi.fn(); const second = vi.fn();
    const { unmount } = render(<GoogleButton clientId="cid" text="continue_with" locale="ar" onCredential={first} />);
    unmount();
    render(<GoogleButton clientId="cid" text="signup_with" locale="ar" onCredential={second} />);
    expect(initialize).toHaveBeenCalledTimes(1);
    expect(renderButton).toHaveBeenCalledTimes(2);
    act(() => { initialize.mock.calls[0][0].callback({ credential: 'tok' }); });
    expect(second).toHaveBeenCalledWith({ credential: 'tok' });
    expect(first).not.toHaveBeenCalled();
  });

  it('no client id: nothing is drawn and no script is loaded', () => {
    delete (window as any).google;
    const { container } = render(<GoogleButton clientId={undefined} text="signup_with" locale="ar" onCredential={() => {}} />);
    expect(container.innerHTML).toBe('');
    expect(document.getElementById('google-identity-script')).toBeNull();
  });

  it('the script is added once, however many buttons wait for it', async () => {
    delete (window as any).google;
    vi.useFakeTimers();
    render(<><GoogleButton clientId="cid" text="continue_with" locale="ar" onCredential={() => {}} /><GoogleButton clientId="cid" text="signup_with" locale="ar" onCredential={() => {}} /></>);
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(document.querySelectorAll('#google-identity-script')).toHaveLength(1);
    vi.useRealTimers();
  });
});
