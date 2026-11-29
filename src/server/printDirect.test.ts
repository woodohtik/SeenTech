import { describe, expect, it } from 'vitest';
import { directPollFields } from './printDirect';

// seen-vercel-usage-print-agent-task.md, phase 2: /api/print/agent/hello
// tells a new agent to ask Supabase directly; an old one ignores the fields.
describe('directPollFields', () => {
  it('the direct mode with the public URL and key, every 2 seconds', () => {
    expect(directPollFields({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'anon' }))
      .toEqual({ pollMode: 'direct', supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: 'anon', pollIntervalMs: 2000 });
  });
  it('without either value: nothing (the agent stays on the old path)', () => {
    expect(directPollFields({ VITE_SUPABASE_URL: 'https://x.supabase.co' })).toEqual({});
    expect(directPollFields({})).toEqual({});
  });
  it('never the service key', () => {
    expect(JSON.stringify(directPollFields({ VITE_SUPABASE_URL: 'u', VITE_SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 'secret' }))).not.toContain('secret');
  });
});
