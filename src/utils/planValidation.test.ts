import { describe, it, expect } from 'vitest';
import { validatePlanForm, limitBelowFreePlan, limitText } from './planValidation';

describe('validatePlanForm', () => {
  it('accepts a fully valid new-plan input', () => {
    const result = validatePlanForm({ id: 'pro', name: 'Pro', price: '249', maxStaff: '10', maxOrders: '5000' }, false);
    expect(result).toEqual({ valid: true, errors: {} });
  });

  it('requires a non-empty id when creating', () => {
    const result = validatePlanForm({ id: '', name: 'Pro', price: '249', maxStaff: '10', maxOrders: '5000' }, false);
    expect(result.valid).toBe(false);
    expect(result.errors.id).toBeTruthy();
  });

  it('rejects an id that does not match the slug pattern', () => {
    const result = validatePlanForm({ id: 'Pro Plan!', name: 'Pro', price: '249', maxStaff: '10', maxOrders: '5000' }, false);
    expect(result.valid).toBe(false);
    expect(result.errors.id).toBeTruthy();
  });

  it('does not require id when editing (field is locked, not re-validated)', () => {
    const result = validatePlanForm({ id: '', name: 'Pro', price: '249', maxStaff: '10', maxOrders: '5000' }, true);
    expect(result.errors.id).toBeUndefined();
  });

  it('requires a non-empty name', () => {
    const result = validatePlanForm({ id: 'pro', name: '', price: '249', maxStaff: '10', maxOrders: '5000' }, false);
    expect(result.valid).toBe(false);
    expect(result.errors.name).toBeTruthy();
  });

  it('rejects a negative price', () => {
    const result = validatePlanForm({ id: 'pro', name: 'Pro', price: '-1', maxStaff: '10', maxOrders: '5000' }, false);
    expect(result.valid).toBe(false);
    expect(result.errors.price).toBeTruthy();
  });

  it('rejects a non-numeric price', () => {
    const result = validatePlanForm({ id: 'pro', name: 'Pro', price: 'abc', maxStaff: '10', maxOrders: '5000' }, false);
    expect(result.valid).toBe(false);
    expect(result.errors.price).toBeTruthy();
  });

  it('rejects a blank price instead of silently treating it as 0 (Number("") === 0)', () => {
    const result = validatePlanForm({ id: 'pro', name: 'Pro', price: '', maxStaff: '10', maxOrders: '5000' }, false);
    expect(result.valid).toBe(false);
    expect(result.errors.price).toBeTruthy();
  });

  it('rejects a whitespace-only price', () => {
    const result = validatePlanForm({ id: 'pro', name: 'Pro', price: '   ', maxStaff: '10', maxOrders: '5000' }, false);
    expect(result.valid).toBe(false);
    expect(result.errors.price).toBeTruthy();
  });

  it('accepts price of exactly 0 (free plan)', () => {
    const result = validatePlanForm({ id: 'free', name: 'Free', price: '0', maxStaff: '1', maxOrders: '100' }, false);
    expect(result.valid).toBe(true);
  });

  it('rejects a negative maxStaff', () => {
    const result = validatePlanForm({ id: 'pro', name: 'Pro', price: '0', maxStaff: '-1', maxOrders: '5000' }, false);
    expect(result.valid).toBe(false);
    expect(result.errors.maxStaff).toBeTruthy();
  });

  it('rejects a non-integer maxStaff', () => {
    const result = validatePlanForm({ id: 'pro', name: 'Pro', price: '0', maxStaff: '2.5', maxOrders: '5000' }, false);
    expect(result.valid).toBe(false);
    expect(result.errors.maxStaff).toBeTruthy();
  });

  it('rejects a negative maxOrders', () => {
    const result = validatePlanForm({ id: 'pro', name: 'Pro', price: '0', maxStaff: '1', maxOrders: '-5' }, false);
    expect(result.valid).toBe(false);
    expect(result.errors.maxOrders).toBeTruthy();
  });

  it('accepts maxStaff of exactly 0', () => {
    const result = validatePlanForm({ id: 'pro', name: 'Pro', price: '0', maxStaff: '0', maxOrders: '0' }, false);
    expect(result.valid).toBe(true);
  });
});

// seen-superadmin-audit-2026-12-10-task.md, phase 1 and phase 2 item 11: 0 is
// «بلا حد» for both limits, and a paid plan below the free plan's limits is flagged.
describe('limitBelowFreePlan', () => {
  const free = { maxStaff: 2, maxOrders: 0 };
  it('a paid plan with fewer staff than the free plan', () => {
    expect(limitBelowFreePlan({ price: '999', maxStaff: '1', maxOrders: '0' }, free)).toEqual(['maxStaff']);
  });
  it('a limited order count is below the free plan\'s unlimited (0) one', () => {
    expect(limitBelowFreePlan({ price: '999', maxStaff: '5', maxOrders: '100' }, free)).toEqual(['maxOrders']);
  });
  it('0 staff on the paid plan is unlimited, so never below', () => {
    expect(limitBelowFreePlan({ price: '999', maxStaff: '0', maxOrders: '0' }, free)).toEqual([]);
  });
  it('a free plan, or no free plan to compare with, is not flagged', () => {
    expect(limitBelowFreePlan({ price: '0', maxStaff: '1', maxOrders: '5' }, free)).toEqual([]);
    expect(limitBelowFreePlan({ price: '999', maxStaff: '1', maxOrders: '5' }, null)).toEqual([]);
  });
});

it('limitText: 0 reads «بلا حد»', () => {
  expect(limitText(0, 'بلا حد')).toBe('بلا حد');
  expect(limitText(5, 'بلا حد')).toBe('5');
});
