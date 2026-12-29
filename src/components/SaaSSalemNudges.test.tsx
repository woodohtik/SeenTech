// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('./assistant/useAssistantStatus', () => ({ getAuthHeader: async () => ({ Authorization: 'Bearer t' }) }));

import SaaSSalemNudges from './SaaSSalemNudges';

// seen-salem-employee-task.md, phase 4, item 7: the platform's switch for Salem's own messages, and the last 30
// days' sent and opened from the preview.
let puts: unknown[] = [];
beforeEach(() => {
  puts = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') { puts.push(JSON.parse(String(init.body))); return new Response('{}', { status: 200 }); }
    return new Response(JSON.stringify({ enabled: true, sent: 1234, clicked: 87 }), { status: 200 });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('SaaSSalemNudges', () => {
  it('the counts, in English digits, and the switch turns them off for every shop', async () => {
    const { container } = render(<SaaSSalemNudges />);
    const sw = await screen.findByRole('switch');
    expect(container.querySelector('[data-nudges-sent]')?.textContent).toBe('1,234');
    expect(container.querySelector('[data-nudges-clicked]')?.textContent).toBe('87');
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(sw);
    await waitFor(() => expect(sw.getAttribute('aria-checked')).toBe('false'));
    expect(puts).toEqual([{ enabled: false }]);
  });
});
