import { describe, it, expect } from 'vitest';
import { refusalNotice } from './chatRefusal';

const t = (key: string) => `t:${key}`;
const res = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe('refusalNotice', () => {
  it('a 403 is "disabled", with the server own sentence', async () => {
    expect(await refusalNotice(res(403, { message: 'المساعد الذكي مقفل حتى يفعّله صاحب المحل.' }), t))
      .toEqual({ kind: 'disabled', message: 'المساعد الذكي مقفل حتى يفعّله صاحب المحل.', canRetry: false });
  });

  it('a 429 is "limit", a 503 "not configured", with the page text when the server sends none', async () => {
    expect(await refusalNotice(res(429, {}), t)).toEqual({ kind: 'limit', message: 't:ai.daily_limit_reached', canRetry: false });
    expect(await refusalNotice(res(503, {}), t)).toEqual({ kind: 'not_configured', message: 't:ai.not_configured_message', canRetry: false });
  });

  it('anything else is not a refusal', async () => {
    expect(await refusalNotice(res(200, {}), t)).toBeNull();
    expect(await refusalNotice(res(500, {}), t)).toBeNull();
  });
});
