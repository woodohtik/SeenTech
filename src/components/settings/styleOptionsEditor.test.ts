import { describe, expect, it } from 'vitest';
import { resolveStyleOptions, type StyleOptionRow } from '../../constants/styleOptions';
import { groupRows, moveOption, toggleHidden, addCustomOption, STYLE_CUSTOM_LIMIT } from './styleOptionsEditor';

// seen-measurement-templates-task.md, phase 5: the shop orders, hides and
// adds its own tailoring options; each change saves the group's rows.
const T = 'ad100000-0000-4000-8000-000000000001';
const collar = (rows: StyleOptionRow[] = []) => resolveStyleOptions(rows).find((g) => g.key === 'collarType')!;

describe('styleOptionsEditor', () => {
  it('the group\'s rows: every option, in order, sort by tens', () => {
    expect(groupRows(T, collar(), collar().all).map((r) => [r.option_key, r.kind, r.sort, r.hidden])).toEqual([
      ['classic', 'builtin', 0, false], ['mandarin', 'builtin', 10, false], ['mandarin2', 'builtin', 20, false],
    ]);
  });
  it('moves an option up and down; not past either end', () => {
    expect(moveOption(collar().all, 'mandarin', -1).map((o) => o.id)).toEqual(['mandarin', 'classic', 'mandarin2']);
    expect(moveOption(collar().all, 'mandarin2', 1).map((o) => o.id)).toEqual(['classic', 'mandarin', 'mandarin2']);
  });
  it('hides and shows', () => {
    const hidden = toggleHidden(collar().all, 'classic');
    expect(hidden.find((o) => o.id === 'classic')!.hidden).toBe(true);
    expect(toggleHidden(hidden, 'classic').find((o) => o.id === 'classic')!.hidden).toBe(false);
  });
  it('adds the shop\'s own option at the end, with its names and picture', () => {
    const list = addCustomOption(collar(), { ar: ' ياقة المحل ', en: 'Shop collar', ur: '' }, 'https://x/y.webp', () => 'ab12cd');
    const mine = list[list.length - 1];
    expect(mine).toMatchObject({ id: 'c_ab12cd', kind: 'custom', label: 'ياقة المحل', imageUrl: 'https://x/y.webp', labels: { ar: 'ياقة المحل', en: 'Shop collar', ur: null } });
    expect(groupRows(T, collar(), list).at(-1)).toMatchObject({ option_key: 'c_ab12cd', kind: 'custom', label_ar: 'ياقة المحل', image_url: 'https://x/y.webp', sort: 30 });
  });
  it('refuses on a database enum group, with no Arabic name, or past the limit', () => {
    const closure = resolveStyleOptions([]).find((g) => g.key === 'closureType')!;
    expect(() => addCustomOption(closure, { ar: 'x', en: '', ur: '' }, null, () => 'ab12cd')).toThrow('enum_group');
    expect(() => addCustomOption(collar(), { ar: '  ', en: '', ur: '' }, null, () => 'ab12cd')).toThrow('name_required');
    const many = Array.from({ length: STYLE_CUSTOM_LIMIT }, (_, i) => ({ group_key: 'collarType', option_key: `c_own${String(i).padStart(3, '0')}`, kind: 'custom' as const, label_ar: `x${i}`, label_en: null, label_ur: null, image_url: null, sort: i, hidden: false }));
    expect(() => addCustomOption(collar(many), { ar: 'y', en: '', ur: '' }, null, () => 'ab12cd')).toThrow('limit');
  });
});
