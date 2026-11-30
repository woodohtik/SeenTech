// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compareTrees, layoutKeys, mask } from './compare-screens.mjs';

// seen-split-large-files-task.md, phase 0: the before/after of every screen.
const tree = (files: Record<string, string>) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screens-'));
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), text);
  }
  return dir;
};

describe('compare-screens', () => {
  it('masks what differs on every run: the build, dates, times, random codes', () => {
    expect(mask('رقم النسخة: c37c5a5-202611291142')).toBe('رقم النسخة: <build>');
    expect(mask('#7 29/11/2026 11:57 ص نقدي 115.00')).toBe('#7 <date> <time> نقدي 115.00');
    expect(mask('ع عميل الاختبار #35A6A7 29 نوفمبر 2026')).toBe('ع عميل الاختبار #<id> <date>');
    expect(mask('SKU: 46386481 textbox: "96371909"')).toBe('SKU: <sku> textbox: "<code>"');
  });
  it('keeps amounts and quantities: 115.00 is not masked', () => {
    expect(mask('الإجمالي 115.00 المتبقي: 65.00 قماش 54.864 متر')).toBe('الإجمالي 115.00 المتبقي: 65.00 قماش 54.864 متر');
  });
  it('the same screens on another run are the same', () => {
    const a = tree({ '400/pos.yml': '- button "دفع"\n- text: 29/11/2026 10:06 ص' });
    const b = tree({ '400/pos.yml': '- button "دفع"\n- text: 30/11/2026 11:57 ص' });
    expect(compareTrees(a, b).changed).toEqual([]);
  });
  it('a button gone, a total changed, a screen that no longer opens: all caught', () => {
    const a = tree({ '400/pos.yml': '- button "دفع"\n- text: 115.00', '400/orders.yml': '- heading "الطلبات"' });
    const b = tree({ '400/pos.yml': '- text: 116.00' });
    const r = compareTrees(a, b);
    expect(r.onlyBefore).toEqual(['400/orders.yml']);
    expect(r.changed[0].gone).toEqual(['- button "دفع"', '- text: 115.00']);
    expect(r.changed[0].fresh).toEqual(['- text: 116.00']);
  });
  it('layout findings compare by screen and check, not by their count detail', () => {
    expect(layoutKeys([{ width: 360, screen: 'dashboard', level: 'warn', check: 'target-under-44', detail: '9' }]))
      .toEqual(['360 dashboard warn target-under-44']);
  });
});

describe('compare-screens: a run on another day', () => {
  it('masks dates written with the right-to-left mark, weekday names and a day and month without a year', () => {
    expect(mask('cell "29‏/11‏/2026"')).toBe('cell "<date>"');
    expect(mask('موعد التسليم: الثلاثاء، 8 ديسمبر')).toBe('موعد التسليم: <day>، <date>');
    expect(mask('أعلى يوم مبيعات 157.50 (الأحد)')).toBe('أعلى يوم مبيعات 157.50 (<day>)');
    expect(mask('paragraph: 29 نوفمبر، 11:57 ص')).toBe('paragraph: <date>، <time>');
  });
  it('keeps the amounts on the same line', () => {
    expect(mask('إجمالي الفترة 157.50 المتوسط اليومي 23.00')).toBe('إجمالي الفترة 157.50 المتوسط اليومي 23.00');
  });
});
