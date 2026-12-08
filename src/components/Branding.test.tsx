// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';

// seen-home-order-login-polish-task.md, phase 5: «يعمل بنظام سين» shows the name and the link of the platform's
// settings, for a visitor too, in the page's own direction.
const WORDS: Record<string, string> = { 'branding.powered_by': 'يعمل بنظام', 'branding.name': 'WRONG', 'common.default_store_name': 'تطبيق سين' };
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => WORDS[k] ?? k }) }));
let user: { id: string } | null = null;
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user }) }));
let row: any = null;
const channels: Array<{ fire: (payload: any) => void }> = [];
const { removed, rowRead } = vi.hoisted(() => ({ removed: vi.fn(), rowRead: vi.fn() }));
vi.mock('../lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { rowRead(table); return { data: row }; } }) }) }),
    channel: () => {
      const c: any = { on: (_e: string, _f: unknown, cb: (p: any) => void) => { c.fire = cb; return c; }, subscribe: () => { channels.push(c); return c; } };
      return c;
    },
    removeChannel: removed,
  },
}));
vi.mock('../lib/apiBase', () => ({ apiUrl: (p: string) => p }));

import Branding from './Branding';
import { BrandingContext, BrandingProvider, PublicBrandingProvider } from '../contexts/BrandingContext';
import { forgetPublicBranding } from '../lib/publicBranding';

const answer = (body: unknown, ok = true) => vi.fn(async (_url: string, _init?: unknown) => ({ ok, status: ok ? 200 : 500, json: async () => body }));
beforeEach(() => { user = null; row = null; channels.length = 0; forgetPublicBranding(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

const fixed = (settings: { companyName: string; websiteUrl: string }, props: React.ComponentProps<typeof Branding> = {}) =>
  render(<BrandingContext.Provider value={{ settings, loading: false }}><Branding {...props} /></BrandingContext.Provider>);

describe('«يعمل بنظام سين»', () => {
  it('shows the name and the link of the settings, in a new tab', () => {
    fixed({ companyName: 'سين تك', websiteUrl: 'https://example.sa/' });
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('https://example.sa/');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(document.querySelector('[data-branding-name]')!.textContent).toBe('سين تك');
    expect(link.textContent).not.toContain('WRONG');
  });

  it('reads in the page\'s own direction: «يعمل بنظام» then the name then the arrow, with no forced direction', () => {
    fixed({ companyName: 'سين', websiteUrl: 'https://seentech.io' });
    const link = screen.getByRole('link');
    expect(link.hasAttribute('dir')).toBe(false);
    expect(link.closest('[dir]')).toBeNull();
    expect(link.textContent).toBe('يعمل بنظام سين');
    const kids = [...link.children];
    expect(kids.map((k) => k.tagName.toLowerCase())).toEqual(['span', 'span', 'svg']);
    expect(kids[1].hasAttribute('data-branding-name')).toBe(true);
  });

  it('collapsed: the name alone, still the link', () => {
    fixed({ companyName: 'سين', websiteUrl: 'https://seentech.io' }, { collapsed: true });
    const link = screen.getByRole('link');
    expect(link.textContent).toBe('سين');
    expect(link.querySelector('svg')).toBeNull();
    expect(link.getAttribute('href')).toBe('https://seentech.io');
  });
});

describe('where the name and the link come from', () => {
  it('a visitor: the public route, with no read of the table and no realtime channel', async () => {
    const fetchMock = answer({ companyName: 'سين تك', websiteUrl: 'https://example.sa/x', storeName: 'leak' });
    vi.stubGlobal('fetch', fetchMock);
    render(<BrandingProvider><Branding /></BrandingProvider>);
    expect(screen.queryByRole('link')).toBeNull(); // nothing until it is known
    const link = await screen.findByRole('link');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/public/branding');
    expect(link.getAttribute('href')).toBe('https://example.sa/x');
    expect(link.textContent).toBe('يعمل بنظام سين تك');
    expect(rowRead).not.toHaveBeenCalled();
    expect(channels).toHaveLength(0);
  });

  it('the route down, or answering a link that is not https: the default name on https://seentech.io', async () => {
    vi.stubGlobal('fetch', answer({}, false));
    const { unmount } = render(<BrandingProvider><Branding /></BrandingProvider>);
    expect((await screen.findByRole('link')).getAttribute('href')).toBe('https://seentech.io');
    expect(screen.getByRole('link').textContent).toBe('يعمل بنظام سين');
    unmount();
    forgetPublicBranding();
    vi.stubGlobal('fetch', answer({ companyName: 'سين', websiteUrl: 'javascript:alert(1)' }));
    render(<BrandingProvider><Branding /></BrandingProvider>);
    expect((await screen.findByRole('link')).getAttribute('href')).toBe('https://seentech.io');
  });

  it('signed in: the row itself and realtime, cleaned the same way, never written over by the route', async () => {
    user = { id: 'u1' };
    row = { value: { companyName: 'من الجدول', websiteUrl: 'https://row.example/' } };
    vi.stubGlobal('fetch', answer({ companyName: 'من المسار', websiteUrl: 'https://route.example/' }));
    const { unmount } = render(<BrandingProvider><Branding /></BrandingProvider>);
    await waitFor(() => expect(screen.getByRole('link').textContent).toBe('يعمل بنظام من الجدول'));
    expect(rowRead).toHaveBeenCalledWith('saas_settings');
    expect(channels).toHaveLength(1);
    channels[0].fire({ new: { value: { companyName: 'بعد الحفظ', websiteUrl: 'http://not-https.example' } } });
    await waitFor(() => expect(screen.getByRole('link').textContent).toBe('يعمل بنظام بعد الحفظ'));
    expect(screen.getByRole('link').getAttribute('href')).toBe('https://seentech.io');
    unmount();
    expect(removed).toHaveBeenCalledTimes(1);
  });

  it('the customer\'s measurements link: the public route only, even with a session in the browser', async () => {
    user = { id: 'u1' };
    vi.stubGlobal('fetch', answer({ companyName: 'سين', websiteUrl: 'https://seentech.io/ar' }));
    render(<PublicBrandingProvider><Branding /></PublicBrandingProvider>);
    expect((await screen.findByRole('link')).getAttribute('href')).toBe('https://seentech.io/ar');
    expect(rowRead).not.toHaveBeenCalled();
    expect(channels).toHaveLength(0);
  });
});
