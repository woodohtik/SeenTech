// The four legal documents, in the three languages. The texts themselves live in
// src/legal/texts/ as the founder wrote them (seen-legal-final-decisions-2026-12-07.md);
// this file only reads them into sections. The Arabic is the text that counts, and
// the English and the Urdu translate it section by section.
import { parseLegal, type LegalSection } from './legalMarkdown';
import { COOKIES_VERSION, PRIVACY_VERSION, REFUND_VERSION, TERMS_VERSION } from './legalVersions';
import * as privacyAr from './texts/privacy.ar';
import * as privacyEn from './texts/privacy.en';
import * as privacyUr from './texts/privacy.ur';
import * as termsAr from './texts/terms.ar';
import * as termsEn from './texts/terms.en';
import * as termsUr from './texts/terms.ur';
import * as refundAr from './texts/refund.ar';
import * as refundEn from './texts/refund.en';
import * as refundUr from './texts/refund.ur';
import * as cookiesAr from './texts/cookies.ar';
import * as cookiesEn from './texts/cookies.en';
import * as cookiesUr from './texts/cookies.ur';

export { TERMS_VERSION, PRIVACY_VERSION, REFUND_VERSION, COOKIES_VERSION } from './legalVersions';
export type { LegalSection, LegalBlock } from './legalMarkdown';

export type LegalLang = 'ar' | 'en' | 'ur';
export type LegalKind = 'privacy' | 'terms' | 'refund' | 'cookies';
export const LEGAL_LANGS: LegalLang[] = ['ar', 'en', 'ur'];
/** In the order the pages' links show them. */
export const LEGAL_KINDS: LegalKind[] = ['privacy', 'terms', 'refund', 'cookies'];
export const LEGAL_PATH: Record<LegalKind, string> = { privacy: '/privacy', terms: '/terms', refund: '/refund', cookies: '/cookies' };

export type LegalDocument = { title: string; version: string; sections: LegalSection[] };
type Source = { TITLE: string; TEXT: string };

const doc = (source: Source, version: string): LegalDocument => ({ title: source.TITLE, version, sections: parseLegal(source.TEXT) });
const three = (ar: Source, en: Source, ur: Source, version: string): Record<LegalLang, LegalDocument> => ({
  ar: doc(ar, version), en: doc(en, version), ur: doc(ur, version),
});

export const PRIVACY = three(privacyAr, privacyEn, privacyUr, PRIVACY_VERSION);
export const TERMS = three(termsAr, termsEn, termsUr, TERMS_VERSION);
export const REFUND = three(refundAr, refundEn, refundUr, REFUND_VERSION);
export const COOKIES = three(cookiesAr, cookiesEn, cookiesUr, COOKIES_VERSION);

export const LEGAL_DOCUMENTS: Record<LegalKind, Record<LegalLang, LegalDocument>> = {
  privacy: PRIVACY, terms: TERMS, refund: REFUND, cookies: COOKIES,
};
