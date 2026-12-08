import { BUSINESS_INFO } from './businessInfo';

// The platform's support address and number. Both are read from businessInfo.ts
// (seen-trust-compliance-task.md, phase 1): the values are written there once.

// seen-readiness-fixes-task.md P5 (PLATFORM-02): the platform's support address
// (the one on the landing page), in place of a personal mailbox.
export const SUPPORT_EMAIL = BUSINESS_INFO.email;

// seen-login-error-messages-task.md: the support WhatsApp number ("contact
// support" on a sign-in error). The founder gave it on 5 December 2026.
export const SUPPORT_WHATSAPP = BUSINESS_INFO.supportPhone;
