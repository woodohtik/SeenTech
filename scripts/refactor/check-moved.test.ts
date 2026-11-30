// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseDiff, unmatched } from './check-moved.mjs';

// seen-split-large-files-task.md: the proof that a split only moved code.
const diff = (removed: string[], added: string[]) =>
  ['+++ b/src/Big.tsx', ...removed.map((l) => `-${l}`), '+++ b/src/Small.tsx', ...added.map((l) => `+${l}`)].join('\n');

describe('check-moved', () => {
  it('a block moved and re-indented is all matched', () => {
    const r = unmatched(parseDiff(diff(['    const a = 1;', '    return a + b;'], ['const a = 1;', '  return a + b;'])));
    expect(r.lost).toEqual([]);
    expect(r.fresh).toEqual([]);
  });
  it('a changed condition is caught on both sides', () => {
    const r = unmatched(parseDiff(diff(['if (total > 0) {'], ['if (total >= 0) {'])));
    expect(r.lost.map((x) => x.line)).toEqual(['if (total > 0) {']);
    expect(r.fresh.map((x) => x.line)).toEqual(['if (total >= 0) {']);
  });
  it('a line removed twice and added once: one is lost', () => {
    const r = unmatched(parseDiff(diff(['save();', 'save();'], ['save();'])));
    expect(r.lost).toHaveLength(1);
  });
  it('braces, blank lines and comments are not counted', () => {
    const r = parseDiff(diff(['}', '', '// note'], ['});']));
    expect(r.removed).toEqual([]);
    expect(r.added).toEqual([]);
  });
});

describe('check-moved: what counts as an import line', () => {
  it('a name inside a multi-line import list, renamed or a type', async () => {
    const { isImportExport } = await import('./check-moved.mjs');
    expect(isImportExport('Layout as LayoutIcon,')).toBe(true);
    expect(isImportExport('type GeneratedRow,')).toBe(true);
    expect(isImportExport('Package,')).toBe(true);
    expect(isImportExport('save();')).toBe(false);
  });
});

describe('check-moved: a dynamic import whose path was re-pointed', () => {
  it('counts as an import line, like a static import', async () => {
    const { isImportExport } = await import('./check-moved.mjs');
    expect(isImportExport('const { supabaseAdmin } = await import("./src/server/supabase-admin.ts");')).toBe(true);
    expect(isImportExport('const { supabaseAdmin } = await import("../supabase-admin.ts");')).toBe(true);
    expect(isImportExport('const x = await fetchThing();')).toBe(false);
  });
});

describe('check-moved: a re-pointed dynamic import anywhere in a line', () => {
  it('matches its old line: only the relative path differs', () => {
    const r = unmatched(parseDiff(diff(
      ['...(await import("./src/server/publicTrackingExtras.ts")).publicTrackingExtras(orderData as any, tenantData),'],
      ['...(await import("../publicTrackingExtras.ts")).publicTrackingExtras(orderData as any, tenantData),'],
    )));
    expect(r.lost).toEqual([]);
    expect(r.fresh).toEqual([]);
  });
  it('still catches a change elsewhere on the line', () => {
    const r = unmatched(parseDiff(diff(['(await import("./a.ts")).run(x)'], ['(await import("../a.ts")).run(y)'])));
    expect(r.lost).toHaveLength(1);
  });
});

describe('check-moved: a dynamic import over three lines', () => {
  it('the path alone on its line matches its re-pointed self', () => {
    const r = unmatched(parseDiff(diff(["'../utils/printManager'"], ["'../../utils/printManager'"])));
    expect(r.lost).toEqual([]);
  });
});
