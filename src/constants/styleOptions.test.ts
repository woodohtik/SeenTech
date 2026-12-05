import { describe, expect, it } from 'vitest';
import {
  offeredStyleGroups,
  STYLE_GROUPS, STYLE_ATTRIBUTE_KEYS, resolveStyleOptions, styleOptionLabel, isEnumStyleGroup, type StyleOptionRow,
} from './styleOptions';

// seen-measurement-templates-task.md, phase 5: tailoring options as data.
const row = (over: Partial<StyleOptionRow> & Pick<StyleOptionRow, 'group_key' | 'option_key' | 'kind'>): StyleOptionRow => ({
  label_ar: null, label_en: null, label_ur: null, image_url: null, sort: 0, hidden: false, ...over,
});

describe('the style groups', () => {
  it('the table of the task, in its order', () => {
    expect(STYLE_GROUPS.map((g) => g.key)).toEqual([
      'collarType', 'collarTip', 'collarPadding', 'pocketShape', 'pocketType', 'cuffStyle', 'cuffType',
      'jabzorShape', 'closureType', 'closureVisibility', 'chestStyle', 'shoulderStyle', 'cuttingType',
    ]);
  });
  it('today\'s options keep their ids and names (old orders and customers read right)', () => {
    const ids = (k: string) => STYLE_GROUPS.find((g) => g.key === k)!.options.map((o) => o.id);
    expect(ids('collarType').slice(0, 2)).toEqual(['classic', 'mandarin']);
    expect(ids('cuffType').slice(0, 2)).toEqual(['square', 'round']);
    expect(ids('closureType')).toEqual(['buttons', 'zipper', 'snaps']);
    expect(STYLE_GROUPS.find((g) => g.key === 'collarType')!.options[0].labelKey).toBe('measurements.style.collarType.classic');
  });
  it('the new groups ride in the line\'s attributes; the database enums take no shop option', () => {
    expect(STYLE_ATTRIBUTE_KEYS).toEqual(['collarTip', 'pocketShape', 'cuffStyle', 'jabzorShape']);
    expect(['collarPadding', 'closureType', 'closureVisibility'].every(isEnumStyleGroup)).toBe(true);
    expect(isEnumStyleGroup('collarType')).toBe(false);
  });
});

describe('resolveStyleOptions', () => {
  it('a shop that changed nothing: the built-in options', () => {
    const groups = resolveStyleOptions([]);
    expect(groups.find((g) => g.key === 'pocketType')!.options.map((o) => o.id)).toEqual(['hidden', 'visible', 'none']);
  });
  it('the shop hides one, orders them, adds its own with a picture', () => {
    const groups = resolveStyleOptions([
      row({ group_key: 'collarType', option_key: 'mandarin2', kind: 'builtin', hidden: true }),
      row({ group_key: 'collarType', option_key: 'mandarin', kind: 'builtin', sort: 1 }),
      row({ group_key: 'collarType', option_key: 'c_abc123', kind: 'custom', label_ar: 'ياقة المحل', image_url: 'https://x/y.webp', sort: 2 }),
    ]);
    const collar = groups.find((g) => g.key === 'collarType')!;
    expect(collar.options.map((o) => o.id)).toEqual(['mandarin', 'c_abc123', 'classic']);
    expect(collar.options[1]).toMatchObject({ label: 'ياقة المحل', imageUrl: 'https://x/y.webp' });
  });
  it('a shop option on a database enum group is ignored', () => {
    const groups = resolveStyleOptions([row({ group_key: 'closureType', option_key: 'c_abc123', kind: 'custom', label_ar: 'x' })]);
    expect(groups.find((g) => g.key === 'closureType')!.options.map((o) => o.id)).toEqual(['buttons', 'zipper', 'snaps']);
  });
});

describe('styleOptionLabel', () => {
  const t = (k: string) => `t:${k}`;
  it('a built-in option by its name', () => {
    expect(styleOptionLabel('collarType', 'classic', resolveStyleOptions([]), t)).toBe('t:measurements.style.collarType.classic');
  });
  it('a shop option by its name, even hidden later', () => {
    const groups = resolveStyleOptions([row({ group_key: 'collarType', option_key: 'c_abc123', kind: 'custom', label_ar: 'ياقة المحل', hidden: true })]);
    expect(styleOptionLabel('collarType', 'c_abc123', groups, t)).toBe('ياقة المحل');
  });
  it('an old value nobody knows any more: shown as stored, never «unknown»', () => {
    expect(styleOptionLabel('collarType', 'oldcut', resolveStyleOptions([]), t)).toBe('oldcut');
  });
});

describe('styleEntries', () => {
  const t = (k: string) => `t:${k}`;
  it('the chosen options in the table\'s order, each by its group and name; empty ones left out', async () => {
    const { styleEntries } = await import('./styleOptions');
    const groups = resolveStyleOptions([row({ group_key: 'collarTip', option_key: 'c_ab12cd', kind: 'custom', label_ar: 'طرف المحل' })]);
    const entries = styleEntries({ closureType: 'snaps', collarType: 'classic', collarTip: 'c_ab12cd', cuffType: '', length: 140 }, groups, t);
    expect(entries.map((e) => [e.group, e.groupLabel, e.label])).toEqual([
      ['collarType', 't:measurements.style_group.collarType', 't:measurements.style.collarType.classic'],
      ['collarTip', 't:measurements.style_group.collarTip', 'طرف المحل'],
      ['closureType', 't:measurements.style_group.closureType', 't:measurements.style.closureType.snaps'],
    ]);
  });
  it('only the groups asked for', async () => {
    const { styleEntries } = await import('./styleOptions');
    expect(styleEntries({ collarType: 'classic', cuttingType: 'saudi' }, resolveStyleOptions([]), t, ['cuttingType']).map((e) => e.group)).toEqual(['cuttingType']);
  });
});

describe('the order form\'s old placeholder values', () => {
  // collarType/cuffType 'plain' and pocketType 'single' were the order form's
  // defaults and match no option: saved on orders where nothing was picked.
  it('read as not chosen -- no entry, no name', async () => {
    const { styleEntries, isUnsetStyleValue } = await import('./styleOptions');
    expect(isUnsetStyleValue('collarType', 'plain')).toBe(true);
    expect(isUnsetStyleValue('pocketType', 'single')).toBe(true);
    expect(isUnsetStyleValue('chestStyle', 'plain')).toBe(false);
    expect(styleEntries({ collarType: 'plain', cuffType: 'plain', pocketType: 'single', chestStyle: 'plain' }, resolveStyleOptions([]), (k) => k).map((e) => e.group)).toEqual(['chestStyle']);
  });
});

// seen-splash-pickers-style-groups-google-signup-task.md, phase 4: a whole group hidden.
describe('a hidden group', () => {
  it('no rows: the 13 groups, all offered', () => {
    const groups = resolveStyleOptions([], []);
    expect(groups).toHaveLength(13);
    expect(groups.every((g) => g.hidden === false)).toBe(true);
    expect(offeredStyleGroups(groups)).toHaveLength(13);
  });

  it('«نوع الرقبة» hidden: still resolved (old values keep their names), not offered', () => {
    const groups = resolveStyleOptions([], [{ group_key: 'collarType', hidden: true }, { group_key: 'cuffType', hidden: false }]);
    expect(groups).toHaveLength(13);
    expect(groups.find((g) => g.key === 'collarType')?.hidden).toBe(true);
    expect(groups.find((g) => g.key === 'cuffType')?.hidden).toBe(false);
    expect(offeredStyleGroups(groups).map((g) => g.key)).not.toContain('collarType');
    expect(offeredStyleGroups(groups)).toHaveLength(12);
  });

  it('every group hidden: none offered', () => {
    const groups = resolveStyleOptions([], STYLE_GROUPS.map((g) => ({ group_key: g.key, hidden: true })));
    expect(offeredStyleGroups(groups)).toEqual([]);
  });

  it('an unknown group key in the rows is ignored', () => {
    expect(resolveStyleOptions([], [{ group_key: 'sleeves', hidden: true }]).every((g) => !g.hidden)).toBe(true);
  });
});

// seen-style-drawings-redesign-task.md, phase 2 (founder question 7): «قطري»
// comes right after «كويتي», also for a shop that saved its own order of the
// four older options -- a built-in option with no row of the shop's sat at the end.
describe('a new built-in option', () => {
  const cutting = (rows: StyleOptionRow[]) => resolveStyleOptions(rows).find((g) => g.key === 'cuttingType')!.options.map((o) => o.id);

  it('«قطري» is third for a shop that changed nothing', () => {
    expect(cutting([])).toEqual(['saudi', 'kuwaiti', 'qatari', 'omani', 'emirati']);
  });

  it('follows «كويتي» in a shop\'s saved order, wherever «كويتي» is', () => {
    const saved = ['omani', 'kuwaiti', 'saudi', 'emirati'].map((id, i) => row({ group_key: 'cuttingType', option_key: id, kind: 'builtin', sort: i }));
    expect(cutting(saved)).toEqual(['omani', 'kuwaiti', 'qatari', 'saudi', 'emirati']);
  });
});
