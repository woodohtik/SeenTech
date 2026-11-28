import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
import { nextImageTags } from './OrderImageBeforeAfter';

// Wave 2 (item 6): a photo's «قبل» / «بعد».
describe('nextImageTags', () => {
  it('marks a photo, and moves it from «قبل» to «بعد»', () => {
    expect(nextImageTags({}, 'a', 'before')).toEqual({ a: 'before' });
    expect(nextImageTags({ a: 'before' }, 'a', 'after')).toEqual({ a: 'after' });
  });
  it('pressing the same one again clears it, others stay', () => {
    expect(nextImageTags({ a: 'before', b: 'after' }, 'a', 'before')).toEqual({ b: 'after' });
  });
});
