/**
 * What happens to a shop's data after its subscription or its trial ends without
 * renewal (seen-legal-final-decisions-2026-12-07.md, decision 10): the account is
 * locked and the data stays SHOP_EXPORT_DAYS, in which the owner can export it
 * or renew; after that it is due for deletion, and is deleted within
 * SHOP_DELETE_WITHIN_DAYS -- by the founder's own confirmation, shop by shop.
 * Nothing deletes a shop's data by itself.
 *
 * The privacy policy, the terms and the refund policy say these numbers
 * (legalDocuments.test.ts holds the texts to them), and the database counts by
 * the same ones (tenants.purge_at = the day the lock began + SHOP_EXPORT_DAYS).
 */
export const SHOP_EXPORT_DAYS = 90;
export const SHOP_DELETE_WITHIN_DAYS = 30;
/** Seen's own financial records (subscription receipts, transfer proofs): decision 11. */
export const FINANCIAL_RECORDS_YEARS = 10;
