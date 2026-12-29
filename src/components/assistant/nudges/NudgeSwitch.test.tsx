// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../useAssistantStatus', () => ({ getAuthHeader: async () => ({ Authorization: 'Bearer t' }) }));

import { NudgeSwitch } from './NudgeSwitch';

// seen-salem-employee-task.md, phase 4: «يراسلني من نفسه» on Salem's page, per employee, on unless turned off.
let saved: unknown[] = [];
let stored = true;
let saveOk = true;
beforeEach(() => {
  saved = []; stored = true; saveOk = true;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') { saved.push(JSON.parse(String(init.body))); return new Response('{}', { status: saveOk ? 200 : 500 }); }
    return new Response(JSON.stringify({ enabled: stored }), { status: 200 });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('NudgeSwitch', () => {
  it('shows what is saved, and turning it off saves off', async () => {
    render(<NudgeSwitch />);
    const sw = await screen.findByRole('switch');
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(sw);
    await waitFor(() => expect(saved).toEqual([{ enabled: false }]));
    expect(sw.getAttribute('aria-checked')).toBe('false');
  });

  it('a save that fails goes back', async () => {
    stored = false;
    saveOk = false;
    render(<NudgeSwitch />);
    const sw = await screen.findByRole('switch');
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    await waitFor(() => expect(saved).toHaveLength(1));
    await waitFor(() => expect(sw.getAttribute('aria-checked')).toBe('false'));
  });
});
