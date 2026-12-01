import { describe, expect, it } from 'vitest';
import { validateMeasurementsPayload } from './validateMeasurementsPayload';

describe('validateMeasurementsPayload', () => {
  it('accepts a full valid payload', () => {
    const result = validateMeasurementsPayload({
      length: 140, chest: 52, collarType: 'classic', collarPadding: 'hard',
      thobeMeasurements: { collar: 40, chest: 52, shoulders: 45, sleeves: 60, length: 140, bottomWidth: 100 },
    });
    expect(result.ok).toBe(true);
  });

  it('rejects a non-object top level input', () => {
    expect(validateMeasurementsPayload(undefined).ok).toBe(false);
    expect(validateMeasurementsPayload(null).ok).toBe(false);
    expect(validateMeasurementsPayload('x').ok).toBe(false);
    expect(validateMeasurementsPayload([1, 2]).ok).toBe(false);
  });

  it('rejects an unknown top-level key', () => {
    expect(validateMeasurementsPayload({ length: 140, hacked: true }).ok).toBe(false);
  });

  it('rejects an out-of-range numeric value', () => {
    expect(validateMeasurementsPayload({ chest: 301 }).ok).toBe(false);
    expect(validateMeasurementsPayload({ chest: -1 }).ok).toBe(false);
  });

  it('rejects a numeric field sent as a string', () => {
    expect(validateMeasurementsPayload({ chest: '52' }).ok).toBe(false);
  });

  it('rejects a free-text field over 40 characters', () => {
    expect(validateMeasurementsPayload({ collarType: 'x'.repeat(41) }).ok).toBe(false);
  });

  it('rejects an invalid enum value', () => {
    expect(validateMeasurementsPayload({ collarPadding: 'medium' }).ok).toBe(false);
  });

  it('rejects an unknown key inside thobeMeasurements', () => {
    expect(validateMeasurementsPayload({ thobeMeasurements: { collar: 40, hacked: 1 } }).ok).toBe(false);
  });

  it('treats thobeMeasurements: null as not provided', () => {
    const result = validateMeasurementsPayload({ chest: 52, thobeMeasurements: null });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.thobeMeasurements).toBeUndefined();
  });

  it('accepts an empty object (no fields changed)', () => {
    expect(validateMeasurementsPayload({}).ok).toBe(true);
  });
});

// seen-measurement-templates-task.md, phase 1: the customer's link accepts,
// in measurements.custom, only the shop's measurements shown to the customer.
describe('validateMeasurementsPayload: the shop template', () => {
  const shown = new Set(['armhole', 'c_tk1abc']);
  it('accepts custom values the link shows', () => {
    expect(validateMeasurementsPayload({ length: 140, custom: { armhole: 24.5 } }, { customKeys: shown }))
      .toEqual({ ok: true, value: { length: 140, custom: { armhole: 24.5 } } });
  });
  it('refuses one it does not show', () => {
    expect(validateMeasurementsPayload({ custom: { backLength: 120 } }, { customKeys: shown }))
      .toEqual({ ok: false, error: 'unknown field: custom.backLength' });
  });
  it('refuses any custom value when the shop shows none (no template given)', () => {
    expect(validateMeasurementsPayload({ custom: { armhole: 1 } })).toEqual({ ok: false, error: 'unknown field: custom.armhole' });
  });
  it('refuses a value that is not a measurement', () => {
    expect(validateMeasurementsPayload({ custom: { armhole: 'x' } }, { customKeys: shown })).toEqual({ ok: false, error: 'invalid value for custom.armhole' });
  });
  it('today\'s payload is unchanged (no custom)', () => {
    expect(validateMeasurementsPayload({ length: 140, chest: 110 })).toEqual({ ok: true, value: { length: 140, chest: 110 } });
  });
});

describe('validateMeasurementsPayload: the new tailoring options (seen-measurement-templates-task.md, phase 5)', () => {
  it('accepts snaps and the four new groups from the public link', () => {
    const r = validateMeasurementsPayload({ closureType: 'snaps', collarTip: 'round', pocketShape: 'pointed', cuffStyle: 'plain', jabzorShape: 'square' });
    expect(r.ok).toBe(true);
  });
});

// seen-splash-pickers-style-groups-google-signup-task.md, phase 4: a group
// the shop hid is ignored -- not refused -- when the link sends it.
describe('validateMeasurementsPayload, a hidden style group', () => {
  it("its value is left out, and doesn't refuse the rest", () => {
    const result = validateMeasurementsPayload(
      { length: 140, collarType: 'classic', closureType: 'not-a-closure', pocketType: 'visible' },
      { hiddenStyleGroups: new Set(['collarType', 'closureType']) },
    );
    expect(result).toEqual({ ok: true, value: { length: 140, pocketType: 'visible' } });
  });

  it('not hidden: checked as before', () => {
    expect(validateMeasurementsPayload({ closureType: 'not-a-closure' }).ok).toBe(false);
  });
});
