// The versions of the texts in src/legal/texts/, apart from the texts so the
// sign-up screen records them without loading the documents. Change a version
// when its text changes, so a new acceptance is asked for (LegalReacceptGate).
//
// 2026-12-07: the founder's final texts (seen-legal-final-decisions-2026-12-07.md,
// decision 1). The four share the date; each keeps its own name so one can move alone.
export const TERMS_VERSION = '2026-12-07';
// 2026-12-10: the privacy policy alone -- Google (Sheets) in its table of processors
// (seen-leads-sheet-crm-task.md, Q5). The rest of its text, and the other three, unchanged.
// 2026-12-29: the privacy policy alone again -- what is kept of the assistant: numbers only, and the questions it
// couldn't answer for 90 days with numbers hidden (seen-assistant-admin-task.md, phase 4).
export const PRIVACY_VERSION = '2026-12-29';
export const REFUND_VERSION = '2026-12-07';
export const COOKIES_VERSION = '2026-12-07';

/**
 * «آخر تحديث» on every legal page. It is the day the texts are published on
 * production: set it in the commit that goes out with the founder's «ادفع».
 */
export const LEGAL_UPDATED = { ar: '9 ديسمبر 2026', en: '9 December 2026', ur: '9 دسمبر 2026' } as const;

/**
 * The «مسودة» line across the top of the legal pages. It stays while the texts are
 * on staging only, and comes off in the commit that goes out with the founder's
 * «ادفع» (decision 1) -- not before. Off since the texts went to production (pull request 37,
 * 9 December 2026 in Riyadh).
 */
export const LEGAL_DRAFT_BANNER = false;
