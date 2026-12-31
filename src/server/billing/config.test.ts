import { describe, expect, it } from 'vitest';
import { appOrigin, moyasarStatus } from './config';

// seen-moyasar-payments-task.md, phase 1: staging takes test keys only, production live ones only.
const set = { MOYASAR_SECRET_KEY: 'sk_test_x', MOYASAR_WEBHOOK_SECRET: 's', MOYASAR_MODE: 'test' };
const missing = (env: Record<string, string>) => { const s = moyasarStatus(env); return s.ready ? [] : s.missing; };

describe('moyasarStatus', () => {
  it('is off without the keys, and says which', () => {
    expect(missing({})).toEqual(['MOYASAR_SECRET_KEY', 'MOYASAR_WEBHOOK_SECRET', 'MOYASAR_MODE']);
    expect(missing({ ...set, MOYASAR_WEBHOOK_SECRET: '' })).toEqual(['MOYASAR_WEBHOOK_SECRET']);
  });
  it('is off when the key is not the mode\'s, or the mode is not the environment\'s', () => {
    expect(missing({ ...set, MOYASAR_SECRET_KEY: 'sk_live_x' })).toHaveLength(1);
    expect(missing({ ...set, VERCEL_ENV: 'production' })).toEqual(['MOYASAR_MODE=live']);
    expect(missing({ ...set, MOYASAR_SECRET_KEY: 'sk_live_x', MOYASAR_MODE: 'live', VERCEL_ENV: 'preview' })).toEqual(['MOYASAR_MODE=test']);
    expect(moyasarStatus({ ...set, MOYASAR_SECRET_KEY: 'sk_live_x', MOYASAR_MODE: 'live', VERCEL_ENV: 'production' }).ready).toBe(true);
  });
  it('talks to Moyasar only; the stand-in is for this machine', () => {
    const api = (env: Record<string, string>) => { const s = moyasarStatus({ ...set, ...env }); return s.ready && s.config.apiUrl; };
    expect(api({ MOYASAR_API_URL: 'http://127.0.0.1:4055' })).toBe('http://127.0.0.1:4055');
    expect(api({ MOYASAR_API_URL: 'http://127.0.0.1:4055', VERCEL: '1' })).toBe('https://api.moyasar.com');
    expect(api({ MOYASAR_API_URL: 'https://evil.example' })).toBe('https://api.moyasar.com');
  });
  it('the return address is ours', () => {
    expect(appOrigin({ VERCEL_ENV: 'production', APP_URL: 'https://other.example' })).toBe('https://www.seentech.io');
    expect(appOrigin({ VERCEL: '1' })).toBe('https://staging.seentech.io');
    expect(appOrigin({ APP_URL: 'javascript:alert(1)' })).toBe('http://localhost:3000');
  });
});
