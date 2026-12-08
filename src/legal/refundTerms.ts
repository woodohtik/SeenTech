/**
 * The refund policy's numbers (seen-legal-final-decisions-2026-12-07.md), for the
 * places outside the policy that repeat them: the subscription screen's line
 * above the confirm button and the subscription receipt. legalDocuments.test.ts
 * holds the policy's own text to the same numbers.
 */
/** A full refund within this many days of the first paid subscription's activation, once per shop. */
export const REFUND_GUARANTEE_DAYS = 30;
/** A renewal can be cancelled and refunded within this many days, if the new term was not used. */
export const RENEWAL_REFUND_DAYS = 7;
/** A subscription is activated within this many business days of the transfer proof. */
export const ACTIVATION_BUSINESS_DAYS = 3;
