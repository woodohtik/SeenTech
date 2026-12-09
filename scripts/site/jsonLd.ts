import { BUSINESS_INFO } from '../../src/constants/businessInfo';
import { identityLine, postalAddress, socialProfileUrls, type IdentityInfo } from '../../src/constants/businessIdentity';
import { SITE_ORIGIN } from '../blog/siteOrigin';
import { SITE_PRICE_SAR } from './sitePrice';
import { SITE_PAGES } from './clusterLinks';
import { plainText } from './markdown';
import type { SiteFaq } from './pageContent';

/** FAQPage with the questions and answers exactly as the page shows them. */
export function buildSiteFaqJsonLd(faq: SiteFaq[]): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: plainText(f.a) } })),
  };
}

export function buildBreadcrumbJsonLd(name: string, path: string): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${SITE_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name, item: `${SITE_ORIGIN}${path}` },
    ],
  };
}

/**
 * The company, on the home page and on «عن سين» (seen-geo-visibility-task.md,
 * phase 1): its names, its unified number, its whole address and its official
 * accounts, every one of them from src/constants/businessInfo.ts. Only the
 * accounts that exist: with none there is no sameAs.
 */
export function buildOrganizationJsonLd(info: IdentityInfo = BUSINESS_INFO): object {
  const sameAs = socialProfileUrls(info);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: info.siteName,
    legalName: info.legalName.ar,
    alternateName: [...info.alternateNames],
    description: identityLine(info),
    url: `${SITE_ORIGIN}/`,
    logo: `${SITE_ORIGIN}/icon-512.png`,
    email: info.email,
    identifier: { '@type': 'PropertyValue', propertyID: 'الرقم الوطني الموحد', value: info.unifiedNumber },
    address: postalAddress(info),
    areaServed: info.postal.countryCode,
    ...(sameAs.length ? { sameAs } : {}),
  };
}

/** The product and its one price. `offer` adds to the Offer (the pricing page names its own address). No ratings: there are none. */
export function buildSoftwareJsonLd(offer: Record<string, string> = {}): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'سين',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: `${SITE_ORIGIN}/`,
    description: 'نظام لإدارة محلات تفصيل الثياب: الطلبات والمقاسات ومراحل التفصيل والدفع والفواتير وفوترة زاتكا.',
    offers: { '@type': 'Offer', priceCurrency: 'SAR', price: String(SITE_PRICE_SAR), ...offer },
  };
}

/** The home page's Organization and SoftwareApplication (the task's reference file). */
export const buildHomeJsonLd = (): object[] => [buildOrganizationJsonLd(), buildSoftwareJsonLd()];

/** What a page adds to its BreadcrumbList and FAQPage (seen-aeo-ai-search-task.md, phase 2). */
export function buildPageExtraJsonLd(key: string): object[] {
  if (key === 'pricing') {
    return [buildSoftwareJsonLd({ url: `${SITE_ORIGIN}${SITE_PAGES.pricing.path}`, description: 'اشتراك سنوي يشمل ربط زاتكا والتجهيز في المحل والتدريب.' })];
  }
  if (key === 'about') return [buildOrganizationJsonLd()];
  return [];
}

/** A JSON-LD script tag; "<" is escaped so the text cannot close the tag. */
export const jsonLdTag = (data: object) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
