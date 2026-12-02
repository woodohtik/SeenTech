import { describe, expect, it } from 'vitest';
import { missingMeasurementsNote } from './cuttingMeasurements';

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key);

// seen-full-live-audit-2026-12-02-task.md, M7 (question 3): an order went to
// «قص القماش» with every measurement empty and nothing said so. A warning
// that names what is missing, with «كمّل على أي حال» -- not a refusal.
describe('what is missing before cutting', () => {
  it('nothing recorded at all: says so, without sixteen names', () => {
    expect(missingMeasurementsNote({}, 'thobe', t)).toBe('orders.cutting_no_measurements_none');
    expect(missingMeasurementsNote(null, 'thobe', t)).toBe('orders.cutting_no_measurements_none');
  });

  it('some recorded: names the missing ones, the first six and how many more', () => {
    const note = missingMeasurementsNote({ length: 150, shoulder: 48 }, 'thobe', t)!;
    expect(note.startsWith('orders.cutting_no_measurements_some_more:')).toBe(true);
    const o = JSON.parse(note.slice('orders.cutting_no_measurements_some_more:'.length));
    expect(o.list.split('، ')).toHaveLength(6);
    expect(o.list).not.toContain('measurements.length');
    expect(o.more).toBeGreaterThan(0);
  });

  it('a trade with no body measurements, or everything recorded: nothing to warn about', () => {
    expect(missingMeasurementsNote({}, null, t)).toBeNull();
    expect(missingMeasurementsNote({}, 'none', t)).toBeNull();
  });
});
