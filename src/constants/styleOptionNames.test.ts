import { describe, expect, it } from 'vitest';
import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import ur from '../i18n/locales/ur.json';
import { STYLE_GROUPS } from './styleOptions';

/**
 * seen-order-page-look-saudi-names-task.md, phase 2: every tailoring group and
 * option is named by a key of its own (measurements.style_group.<group>,
 * measurements.style.<group>.<option>) -- not one shared with the inventory
 * screens, which keep their names -- in the three languages, with the names
 * Saudi tailors use.
 */
const get = (d: unknown, key: string): unknown => key.split('.').reduce<any>((x, p) => (x == null ? x : x[p]), d);
const LANGS = { ar, en, ur } as const;

describe('tailoring option names', () => {
  it('every group and option has its own key, filled in ar / en / ur', () => {
    for (const g of STYLE_GROUPS) {
      expect(g.labelKey).toBe(`measurements.style_group.${g.key}`);
      for (const o of g.options) expect(o.labelKey).toBe(`measurements.style.${g.key}.${o.id}`);
      for (const [lang, d] of Object.entries(LANGS)) {
        for (const key of [g.labelKey, ...g.options.map((o) => o.labelKey)]) {
          const v = get(d, key);
          expect(typeof v === 'string' && v.trim() !== '', `${lang} ${key}`).toBe(true);
        }
      }
    }
  });

  it('the Saudi names (table b)', () => {
    const want: Record<string, string> = {
      'measurements.style_group.collarType': 'نوع الرقبة',
      'measurements.style.collarType.classic': 'قلاب',
      'measurements.style.collarType.mandarin': 'حبة',
      'measurements.style.collarType.mandarin2': 'حبتين',
      'measurements.style_group.collarPadding': 'حشوة الرقبة',
      'measurements.style_group.cuffStyle': 'الكم',
      'measurements.style.cuffStyle.plain': 'سادة',
      'measurements.style.cuffStyle.button': 'كبك زرار',
      'measurements.style.cuffStyle.cufflink': 'كبك',
      'measurements.style_group.cuffType': 'شكل الكبك',
      'measurements.style.cuffType.round': 'مدوّر',
      'measurements.style.closureType.buttons': 'زرار',
      // unchanged
      'measurements.style.collarPadding.hard': 'قاسي',
      'measurements.style.closureType.snaps': 'طقطق',
      'measurements.style.pocketShape.flap': 'بغطاء',
      'measurements.style_group.collarTip': 'طرف الرقبة',
    };
    for (const [key, name] of Object.entries(want)) expect(get(ar, key), key).toBe(name);
    expect(get(en, 'measurements.style.collarType.classic')).toBe('Turn-down');
    expect(get(ur, 'measurements.style.collarType.mandarin')).toBe('حبہ (ایک بٹن)');
  });

  it('the inventory screens keep their names (the shared keys are untouched)', () => {
    expect(get(ar, 'inventory.collar_type')).toBe('نوع الياقة');
    expect(get(ar, 'customers.visual_classic')).toBe('كلاسيك');
    expect(get(ar, 'inventory.cuff_type')).toBe('نوع الكبك');
    expect(get(ar, 'inventory.button')).toBe('أزرار');
  });
});
