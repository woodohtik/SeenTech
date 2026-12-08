import { describe, expect, it, vi } from 'vitest';

vi.mock('../logger.ts', () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));
let row: { data: any; error: any } = { data: null, error: null };
const asked: string[] = [];
vi.mock('../supabase-admin.ts', () => ({
  supabaseAdmin: {
    from: (table: string) => ({
      select: (columns: string) => ({ eq: (column: string, value: string) => ({ maybeSingle: async () => { asked.push(`${table}.${columns} ${column}=${value}`); return row; } }) }),
    }),
  },
}));

import { DEFAULT_BRANDING, publicBranding } from '../../shared/branding';
import { registerPublicBrandingRoute } from './publicBranding';

// seen-home-order-login-polish-task.md, phase 5: «يعمل بنظام سين» from the platform's settings, for a visitor.
describe('publicBranding', () => {
  it('the name and the link as the settings hold them', () => {
    expect(publicBranding({ companyName: ' سين تك ', websiteUrl: 'https://example.sa/home' })).toEqual({ companyName: 'سين تك', websiteUrl: 'https://example.sa/home' });
  });

  it('two fields only, whatever else the row holds', () => {
    const out = publicBranding({ companyName: 'سين', websiteUrl: 'https://seentech.io', storeName: 'x', supportPhone: '0500000000', secret: 'k' });
    expect(Object.keys(out).sort()).toEqual(['companyName', 'websiteUrl']);
  });

  it.each([
    ['no row', null],
    ['an empty row', {}],
    ['empty words', { companyName: '   ', websiteUrl: '' }],
    ['not an object', 'سين'],
    ['wrong kinds', { companyName: 5, websiteUrl: ['https://a.sa'] }],
  ])('the default for %s', (_label, value) => {
    expect(publicBranding(value)).toEqual({ companyName: 'سين', websiteUrl: 'https://seentech.io' });
    expect(DEFAULT_BRANDING).toEqual({ companyName: 'سين', websiteUrl: 'https://seentech.io' });
  });

  it.each([
    'http://seentech.io',
    'javascript:alert(1)',
    'data:text/html,<p>x</p>',
    '//seentech.io',
    'seentech.io',
    '#',
    'https://',
    'https://user:pass@seentech.io',
    ' ftp://seentech.io',
  ])('a link that is not https goes back to the default: %s', (websiteUrl) => {
    expect(publicBranding({ companyName: 'سين', websiteUrl }).websiteUrl).toBe('https://seentech.io');
  });

  it('a name is cut at sixty letters', () => {
    expect(publicBranding({ companyName: 'س'.repeat(200) }).companyName).toHaveLength(60);
  });
});

describe('GET /api/public/branding', () => {
  const call = async () => {
    let handler: any;
    registerPublicBrandingRoute({ get: (path: string, h: any) => { expect(path).toBe('/api/public/branding'); handler = h; } } as any);
    const res: any = { headers: {} as Record<string, string>, body: undefined as any, set(k: string, v: string) { this.headers[k] = v; return this; }, json(b: any) { this.body = b; return this; } };
    // asyncHandler does not hand its promise back: wait for the answer itself.
    handler({}, res, (err: unknown) => { throw err; });
    await vi.waitFor(() => expect(res.body).toBeDefined());
    return res;
  };

  it('reads the branding row with the server key and answers the two fields, cached five minutes', async () => {
    row = { data: { value: { companyName: 'سين', websiteUrl: 'https://seentech.io/ar', storeName: 'تطبيق' } }, error: null };
    const res = await call();
    expect(asked.at(-1)).toBe('saas_settings.value key=branding');
    expect(res.body).toEqual({ companyName: 'سين', websiteUrl: 'https://seentech.io/ar' });
    expect(res.headers['Cache-Control']).toBe('public, max-age=300');
  });

  it('no setting: the default, cached the same', async () => {
    row = { data: null, error: null };
    const res = await call();
    expect(res.body).toEqual({ companyName: 'سين', websiteUrl: 'https://seentech.io' });
    expect(res.headers['Cache-Control']).toBe('public, max-age=300');
  });

  it('a link that is not https in the settings never reaches the page', async () => {
    row = { data: { value: { companyName: 'سين', websiteUrl: 'javascript:alert(1)' } }, error: null };
    expect((await call()).body.websiteUrl).toBe('https://seentech.io');
  });

  it('a failed read answers the default and is not cached', async () => {
    row = { data: null, error: new Error('down') };
    const res = await call();
    expect(res.body).toEqual({ companyName: 'سين', websiteUrl: 'https://seentech.io' });
    expect(res.headers['Cache-Control']).toBe('no-store');
  });
});
