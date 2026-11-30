import { describe, expect, it } from 'vitest';
import { resolveMeasurementTemplate } from '../../constants/measurementTemplate';
import { MEASUREMENT_FIELDS } from '../../constants/measurementFields';
import {
  draftFrom, moveItem, addLibraryItem, addCustomItem, archiveItem, updateItem, draftToRows, resetPlan, CUSTOM_LIMIT,
} from './measurementTemplateEditor';

// seen-measurement-templates-task.md, phase 2: the settings screen's edits, as pure steps.
const base = () => draftFrom(resolveMeasurementTemplate([], 'thobe'));

describe('the template editor', () => {
  it('starts from the template: today\'s sixteen in order', () => {
    expect(base().map((i) => i.key)).toEqual(MEASUREMENT_FIELDS.map((f) => f.key));
  });

  it('moves a measurement up or down; not past either end', () => {
    const moved = moveItem(base(), 1, -1);
    expect(moved.slice(0, 2).map((i) => i.key)).toEqual(['shoulder', 'length']);
    expect(moveItem(base(), 0, -1)).toEqual(base());
  });

  it('adds from the library at the end, once', () => {
    const added = addLibraryItem(base(), 'armhole');
    expect(added.at(-1)).toMatchObject({ key: 'armhole', kind: 'library', archived: false });
    expect(addLibraryItem(added, 'armhole')).toHaveLength(17);
  });

  it('a library measurement removed earlier comes back where it was, not twice', () => {
    const back = addLibraryItem(archiveItem(addLibraryItem(base(), 'armhole'), 'armhole'), 'armhole');
    expect(back.filter((i) => i.key === 'armhole')).toEqual([expect.objectContaining({ archived: false })]);
  });

  it('adds the shop\'s own by its name, with a key the database accepts', () => {
    const own = addCustomItem(base(), { ar: 'طول التكة', en: 'Tikka', ur: '', column: 'start', tier: 'basic', maxCm: 50 });
    expect(own.ok).toBe(true);
    if (own.ok) expect(own.items.at(-1)).toMatchObject({ kind: 'custom', labels: { ar: 'طول التكة', en: 'Tikka', ur: null }, maxCm: 50 });
  });

  it('refuses an own measurement with no Arabic name, and the 21st', () => {
    expect(addCustomItem(base(), { ar: '  ', en: '', ur: '', column: 'end', tier: 'basic', maxCm: 100 })).toEqual({ ok: false, error: 'name' });
    let items = base();
    for (let i = 0; i < CUSTOM_LIMIT; i++) {
      const r = addCustomItem(items, { ar: `مقاس ${i}`, en: '', ur: '', column: 'end', tier: 'basic', maxCm: 100 });
      if (r.ok) items = r.items;
    }
    expect(addCustomItem(items, { ar: 'زائد', en: '', ur: '', column: 'end', tier: 'basic', maxCm: 100 })).toEqual({ ok: false, error: 'limit' });
  });

  it('a built-in one is hidden, never removed; a library or own one is archived (its values keep their name)', () => {
    expect(archiveItem(base(), 'chest')).toEqual(base());
    expect(updateItem(base(), 'chest', { hidden: true }).find((i) => i.key === 'chest')?.hidden).toBe(true);
    const own = addCustomItem(base(), { ar: 'خاص', en: '', ur: '', column: 'end', tier: 'basic', maxCm: 100 });
    if (!own.ok) throw new Error('add');
    const key = own.items.at(-1)!.key;
    expect(archiveItem(own.items, key).find((i) => i.key === key)?.archived).toBe(true);
  });

  it('saves every measurement as a row, in the list\'s order', () => {
    const rows = draftToRows(moveItem(base(), 1, -1), 'tenant-1', 'thobe');
    expect(rows).toHaveLength(16);
    expect(rows.slice(0, 2).map((r) => [r.field_key, r.sort, r.kind])).toEqual([['shoulder', 1, 'builtin'], ['length', 2, 'builtin']]);
    expect(rows[0]).toMatchObject({ tenant_id: 'tenant-1', set_key: 'thobe', label_ar: null });
  });

  it('the rows read back as the same list (the preview is the saved result)', () => {
    const own = addCustomItem(addLibraryItem(moveItem(base(), 3, -1), 'armhole'), { ar: 'خاص', en: '', ur: '', column: 'end', tier: 'advanced', maxCm: 60 });
    if (!own.ok) throw new Error('add');
    const rows = draftToRows(own.items, 't', 'thobe');
    expect(resolveMeasurementTemplate(rows, 'thobe').map((f) => f.key)).toEqual(own.items.map((i) => i.key));
  });

  it('back to the default: the built-in and library rows go, the shop\'s own are archived (no customer value is touched)', () => {
    const own = addCustomItem(addLibraryItem(base(), 'armhole'), { ar: 'خاص', en: '', ur: '', column: 'end', tier: 'basic', maxCm: 60 });
    if (!own.ok) throw new Error('add');
    const plan = resetPlan(own.items);
    expect(plan.deleteKeys).toEqual([...MEASUREMENT_FIELDS.map((f) => f.key), 'armhole']);
    expect(plan.archiveKeys).toEqual([own.items.at(-1)!.key]);
  });
});
