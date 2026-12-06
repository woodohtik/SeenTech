import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { render } from './gen-readings-test';
import cases from '../../src/shared/readingsCases.json';

// seen-reports-by-role-study.md, phase 5: the pgTAP file is the truth table, as
// generated -- a case added to readingsCases.json without regenerating fails here.
describe('the readings truth table', () => {
  it('supabase/tests/report_readings_test.sql is generated from src/shared/readingsCases.json', () => {
    const file = fs.readFileSync(path.resolve(__dirname, '../../supabase/tests/report_readings_test.sql'), 'utf8');
    expect(file).toBe(render());
  });

  it('each case names its orders once, and every id it expects is one of them', () => {
    for (const c of cases.openOrders) {
      const keys = c.orders.map((o) => o.key);
      expect(new Set(keys).size, c.name).toBe(keys.length);
      const e = c.expected;
      for (const id of [...e.dueToday.ids, ...e.readyDueToday.ids, ...e.late.ids, ...e.readyNotCollected.ids, ...e.collectOnDelivery.ids]) {
        expect(keys, `${c.name}: ${id}`).toContain(id);
      }
    }
  });
});
