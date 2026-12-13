export interface PlanFormInput {
  id: string;
  name: string;
  price: string;
  maxStaff: string;
  maxOrders: string;
}

export type PlanFormField = 'id' | 'name' | 'price' | 'maxStaff' | 'maxOrders';

export interface PlanFormValidation {
  valid: boolean;
  errors: Partial<Record<PlanFormField, string>>;
}

/** Lowercase letters/digits/underscore, 2-40 chars, must start with a letter. Matches the existing seeded ids (free, basic). */
export const PLAN_ID_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;

function isNonNegativeInteger(value: string): boolean {
  if (value.trim() === '') return false;
  const n = Number(value);
  return Number.isFinite(n) && Number.isInteger(n) && n >= 0;
}

/**
 * docs/superpowers/plans/2026-10-20-plans-management.md (Task 1) -- pure,
 * no React/Supabase dependency, so the plans-catalog create/edit modal's
 * client-side checks can be unit-tested in isolation. Mirrors the DB's own
 * CHECK constraints (price/max_staff/max_orders >= 0, max_staff/max_orders
 * additionally INTEGER) so a rejected submission never has to round-trip
 * to Postgres first. `id` is only validated when creating -- it's the PK
 * and immutable after creation, so the edit form renders it read-only and
 * this function must not block a save with a (deliberately ignored) blank.
 */
export function validatePlanForm(input: PlanFormInput, isEditing: boolean): PlanFormValidation {
  const errors: PlanFormValidation['errors'] = {};

  if (!isEditing) {
    if (!input.id.trim()) {
      errors.id = 'required';
    } else if (!PLAN_ID_PATTERN.test(input.id)) {
      errors.id = 'invalid_format';
    }
  }

  if (!input.name.trim()) {
    errors.name = 'required';
  }

  if (input.price.trim() === '') {
    errors.price = 'required';
  } else {
    const price = Number(input.price);
    if (!Number.isFinite(price) || price < 0) {
      errors.price = 'invalid';
    }
  }

  if (!isNonNegativeInteger(input.maxStaff)) {
    errors.maxStaff = 'invalid';
  }

  if (!isNonNegativeInteger(input.maxOrders)) {
    errors.maxOrders = 'invalid';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/** A plan limit of 0 is «بلا حد» (max_staff: enforce_staff_plan_limit; max_orders: its trigger). */
export function limitText(value: number, unlimitedLabel: string): string {
  return value > 0 ? String(value) : unlimitedLabel;
}

const limitOf = (v: number) => (v > 0 ? v : Number.POSITIVE_INFINITY);

/**
 * The limits on which a paid plan gives less than the free plan
 * (seen-superadmin-audit-2026-12-10-task.md, phase 2 item 11): shown as a
 * warning in the plan form, not a refusal.
 */
export function limitBelowFreePlan(
  input: Pick<PlanFormInput, 'price' | 'maxStaff' | 'maxOrders'>,
  free: { maxStaff: number; maxOrders: number } | null,
): Array<'maxStaff' | 'maxOrders'> {
  if (!free || !(Number(input.price) > 0)) return [];
  const out: Array<'maxStaff' | 'maxOrders'> = [];
  if (limitOf(Number(input.maxStaff)) < limitOf(free.maxStaff)) out.push('maxStaff');
  if (limitOf(Number(input.maxOrders)) < limitOf(free.maxOrders)) out.push('maxOrders');
  return out;
}
