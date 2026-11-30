// @vitest-environment node
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUDGET_PATH, countLines, findViolations, measure, tighten } from './check-file-sizes.mjs';

// seen-split-large-files-task.md, phase 0: a large file may shrink, never
// grow past its cap; a file with no cap may not pass 800 lines.
describe('the file size ratchet', () => {
  it('counts lines like wc -l, with or without the last newline', () => {
    expect(countLines('')).toBe(0);
    expect(countLines('a\nb\n')).toBe(2);
    expect(countLines('a\nb')).toBe(2);
  });
  it('a capped file over its cap fails; at its cap passes', () => {
    expect(findViolations({ 'src/A.tsx': 1001 }, { 'src/A.tsx': 1000 })).toHaveLength(1);
    expect(findViolations({ 'src/A.tsx': 1000 }, { 'src/A.tsx': 1000 })).toHaveLength(0);
  });
  it('a file with no cap may grow to 800 lines, not 801', () => {
    expect(findViolations({ 'src/New.tsx': 800 }, {})).toHaveLength(0);
    expect(findViolations({ 'src/New.tsx': 801 }, {})).toHaveLength(1);
  });
  it('tightening only lowers a cap, and drops a file that is gone', () => {
    expect(tighten({ 'src/A.tsx': 700, 'src/B.tsx': 950 }, { 'src/A.tsx': 1000, 'src/B.tsx': 900, 'src/Gone.tsx': 500 }))
      .toEqual({ 'src/A.tsx': 700, 'src/B.tsx': 900 });
  });
  it('the repository as it stands is within the budget', () => {
    const budget = JSON.parse(fs.readFileSync(BUDGET_PATH, 'utf8'));
    expect(findViolations(measure(), budget)).toEqual([]);
  });
});
