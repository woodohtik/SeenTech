import { describe, expect, it } from 'vitest';
import { offeredVerticals } from './signupVerticals';

// seen-clothing-direction-task.md, phase 2: furniture is not offered to a new shop; a shop on it still sees its own.
describe('the activities offered to a new shop', () => {
  const list = [{ key: 'mens_tailoring' }, { key: 'womens_tailoring' }, { key: 'furniture' }, { key: 'fabric_store' }];
  it('furniture is not offered', () => {
    expect(offeredVerticals(list).map((v) => v.key)).toEqual(['mens_tailoring', 'womens_tailoring', 'fabric_store']);
  });
  it('a shop already on furniture keeps it in its own list', () => {
    expect(offeredVerticals(list, 'furniture').map((v) => v.key)).toContain('furniture');
  });
});
