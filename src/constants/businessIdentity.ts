// Who Seen is, said the same way to every reader (seen-geo-visibility-task.md,
// phase 1): a search engine, an AI assistant and a visitor all get the company's
// name, its city and its unified number. Another company carries the same name in
// Arabic; these are what tell ours apart. Everything here is built from
// businessInfo.ts -- nothing is typed a second time.
import { BUSINESS_INFO, type SocialProfile } from './businessInfo';

/** What the builders below read. A test passes its own to see that they follow it. */
export interface IdentityInfo {
  siteName: string;
  legalName: { ar: string };
  city: { ar: string };
  unifiedNumber: string;
  email: string;
  website: string;
  alternateNames: readonly string[];
  postal: { street: string; postalCode: string; countryCode: string };
  socialProfiles: readonly SocialProfile[];
  /** Listings in sameAs only (Crunchbase). */
  otherProfiles?: readonly string[];
}

/** seentech.io: the site's address as a visitor types it. */
export const siteHost = (info: IdentityInfo = BUSINESS_INFO): string => new URL(info.website).hostname.replace(/^www\./, '');

/** The structured data's description of the company: one line. */
export const identityLine = (info: IdentityInfo = BUSINESS_INFO): string =>
  `نظام سعودي لإدارة محلات الملابس، تفصيل وجاهز، من ${info.legalName.ar} في ${info.city.ar}`;

/** The sentence llms.txt and «عن سين» open with. */
export const identitySentence = (info: IdentityInfo = BUSINESS_INFO): string =>
  `${info.siteName} (${siteHost(info)}) نظام لإدارة محلات الملابس في السعودية، تفصيل وجاهز، من ${info.legalName.ar} في ${info.city.ar}، الرقم الوطني الموحد ${info.unifiedNumber}.`;

/** The official accounts' addresses, in the order they are shown. */
export const socialProfileUrls = (info: IdentityInfo = BUSINESS_INFO): string[] => info.socialProfiles.map((p) => p.url);

/** The structured data's sameAs: the accounts, then the listings (Crunchbase). */
export const sameAsUrls = (info: IdentityInfo = BUSINESS_INFO): string[] => [...socialProfileUrls(info), ...(info.otherProfiles ?? [])];

/** The national address as schema.org's PostalAddress. */
export const postalAddress = (info: IdentityInfo = BUSINESS_INFO) => ({
  '@type': 'PostalAddress' as const,
  streetAddress: info.postal.street,
  addressLocality: info.city.ar,
  postalCode: info.postal.postalCode,
  addressCountry: info.postal.countryCode,
});
