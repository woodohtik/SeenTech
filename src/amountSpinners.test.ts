import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// seen-full-live-test-2026-12-13-task.md, ت1: every amount field (inputMode="decimal") is drawn with no number arrows.
test('the stylesheet takes the arrows off every amount field', () => {
  const css = readFileSync('src/index.css', 'utf8');
  expect(css).toMatch(/input\[type='number'\]\[inputmode='decimal'\]\s*\{\s*appearance: textfield;/);
  expect(css).toContain("input[type='number'][inputmode='decimal']::-webkit-inner-spin-button");
});
