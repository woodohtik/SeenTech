// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// seen-legal-final-decisions-2026-12-07.md, phase 2 item 1 (decision 15).
const state = vi.hoisted(() => ({
  rpc: vi.fn(async () => ({ error: null as unknown })),
  status: { isEnabled: true, optedIn: false, canOptIn: true, provider: 'OpenAI' } as Record<string, unknown>,
}));
vi.mock('../../lib/supabase/client', () => ({
  supabase: { rpc: state.rpc, auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'ar' } }) }));

import { AssistantOptInNotice, AssistantOptInSetting } from './AssistantOptIn';
import { showsAssistantLauncher } from './useAssistantStatus';

const NOTICE = 'المساعد الذكي يرسل سؤالك وما يلزم من بيانات محلك إلى OpenAI في الولايات المتحدة، خارج المملكة، للإجابة. الإجابات آلية وقد تخطئ. تقدر توقفه في أي وقت من الإعدادات.';

afterEach(() => {
  cleanup();
  state.rpc.mockClear();
  state.status = { isEnabled: true, optedIn: false, canOptIn: true, provider: 'OpenAI' };
  vi.unstubAllGlobals();
});

describe('the assistant is locked until the owner turns it on', () => {
  it('who sees its button: a turned-on shop\'s people, and the owner of one that is not', () => {
    expect(showsAssistantLauncher({ isEnabled: true, optedIn: true, canOptIn: false })).toBe(true);
    expect(showsAssistantLauncher({ isEnabled: true, optedIn: false, canOptIn: true })).toBe(true);
    expect(showsAssistantLauncher({ isEnabled: true, optedIn: false, canOptIn: false })).toBe(false);
    expect(showsAssistantLauncher({ isEnabled: false, optedIn: true, canOptIn: true })).toBe(false);
  });

  it('the owner reads the founder\'s notice, with the provider\'s name and the country, and two equal choices', () => {
    render(<AssistantOptInNotice status={{ canOptIn: true, provider: 'OpenAI' }} onClose={() => {}} onEnabled={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'المساعد الذكي' }).querySelector('[data-assistant-opt-in]')!.textContent).toBe(NOTICE);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['تفعيل', 'ليس الآن']);
  });

  it('«تفعيل» records the owner\'s choice; «ليس الآن» records nothing', async () => {
    const onEnabled = vi.fn();
    const onClose = vi.fn();
    render(<AssistantOptInNotice status={{ canOptIn: true, provider: 'OpenAI' }} onClose={onClose} onEnabled={onEnabled} />);
    fireEvent.click(screen.getByRole('button', { name: 'ليس الآن' }));
    expect(onClose).toHaveBeenCalled();
    expect(state.rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'تفعيل' }));
    await waitFor(() => expect(onEnabled).toHaveBeenCalled());
    expect(state.rpc).toHaveBeenCalledWith('set_assistant_opt_in', { p_on: true });
  });

  it('a failed saving says so and does not open the assistant', async () => {
    state.rpc.mockResolvedValueOnce({ error: { message: 'x' } });
    const onEnabled = vi.fn();
    render(<AssistantOptInNotice status={{ canOptIn: true, provider: 'OpenAI' }} onClose={() => {}} onEnabled={onEnabled} />);
    fireEvent.click(screen.getByRole('button', { name: 'تفعيل' }));
    expect((await screen.findByRole('alert')).textContent).toContain('تعذّر الحفظ');
    expect(onEnabled).not.toHaveBeenCalled();
  });

  it('someone who is not the owner is told it is the owner\'s to turn on, with no button to turn it on', () => {
    render(<AssistantOptInNotice status={{ canOptIn: false, provider: 'OpenAI' }} onClose={() => {}} onEnabled={() => {}} />);
    expect(screen.getByRole('dialog').textContent).toContain('المساعد الذكي مقفل. يفعّله صاحب المحل.');
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['إغلاق']);
  });

  it('a provider the policy does not name: no notice can be honest, so nothing to turn on', () => {
    render(<AssistantOptInNotice status={{ canOptIn: true, provider: null }} onClose={() => {}} onEnabled={() => {}} />);
    expect(screen.getByRole('dialog').textContent).toContain('المساعد الذكي غير متاح الآن.');
    expect(screen.queryByRole('button', { name: 'تفعيل' })).toBeNull();
  });
});

describe('the owner\'s switch in the settings', () => {
  const stubStatus = () => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => state.status })));

  it('a turned-on shop: says so, names where the questions go, and turns off in one press', async () => {
    state.status = { isEnabled: true, optedIn: true, canOptIn: true, provider: 'OpenAI' };
    stubStatus();
    render(<AssistantOptInSetting />);
    await waitFor(() => expect(document.querySelector('[data-assistant-setting]')).not.toBeNull());
    const section = document.querySelector('[data-assistant-setting]') as HTMLElement;
    expect(section.textContent).toContain('مفعّل لهذا المحل.');
    expect(section.textContent).toContain('OpenAI في الولايات المتحدة');
    fireEvent.click(screen.getByRole('button', { name: 'إيقاف المساعد' }));
    await waitFor(() => expect(state.rpc).toHaveBeenCalledWith('set_assistant_opt_in', { p_on: false }));
  });

  it('a locked shop: turning on shows the notice first', async () => {
    stubStatus();
    render(<AssistantOptInSetting />);
    fireEvent.click(await screen.findByRole('button', { name: 'تفعيل المساعد' }));
    expect(screen.getByRole('dialog', { name: 'المساعد الذكي' })).toBeTruthy();
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it('someone who is not the owner has no switch', async () => {
    state.status = { isEnabled: true, optedIn: true, canOptIn: false, provider: 'OpenAI' };
    stubStatus();
    render(<AssistantOptInSetting />);
    await new Promise((r) => setTimeout(r, 20));
    expect(document.querySelector('[data-assistant-setting]')).toBeNull();
  });
});
