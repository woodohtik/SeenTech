import { describe, expect, it } from 'vitest';
import { BUSINESS_INFO } from './businessInfo';
import { identityLine, identitySentence, postalAddress, sameAsUrls, siteHost, socialProfileUrls } from './businessIdentity';

// seen-geo-visibility-task.md, phase 1: who Seen is, said the same way to every
// reader -- a search engine, an AI assistant, a visitor. One company has the
// same name in Arabic; ours is told apart by its city and its unified number.
describe('who Seen is, in one line', () => {
  it('the sentence llms.txt and «عن سين» open with: the site, the company, its city, its unified number', () => {
    // seen-clothing-direction-task.md, phase 3: clothing shops, made to measure and ready-made.
    expect(identitySentence()).toBe('سين (seentech.io) نظام لإدارة محلات الملابس في السعودية، تفصيل وجاهز، من شركة سين تكنولوجي في جدة، الرقم الوطني الموحد 7055324813.');
  });

  it('the structured data\'s description', () => {
    expect(identityLine()).toBe('نظام سعودي لإدارة محلات الملابس، تفصيل وجاهز، من شركة سين تكنولوجي في جدة');
  });

  it('both are built from businessInfo.ts: the legal name, the city, the number and the site are not typed again', () => {
    for (const part of [BUSINESS_INFO.legalName.ar, BUSINESS_INFO.city.ar]) {
      expect(identitySentence()).toContain(part);
      expect(identityLine()).toContain(part);
    }
    expect(identitySentence()).toContain(BUSINESS_INFO.unifiedNumber);
    expect(BUSINESS_INFO.website).toBe(`https://www.${siteHost()}`);
  });
});

describe('the official accounts', () => {
  // The founder sent LinkedIn and Crunchbase on 26 December (seen-clothing-direction-task.md, phase 3): LinkedIn is an
  // account with an icon under the pages; Crunchbase is a listing, in sameAs only.
  it('only the accounts the founder has sent are written: X and LinkedIn under the pages, Crunchbase in sameAs only', () => {
    expect(socialProfileUrls()).toEqual(['https://x.com/getseentech', 'https://www.linkedin.com/company/getseentech']);
    expect(sameAsUrls()).toEqual(['https://x.com/getseentech', 'https://www.linkedin.com/company/getseentech', 'https://www.crunchbase.com/organization/seen-seentech-io']);
  });

  it('each is an https address, written once, with a name to read out', () => {
    const urls = socialProfileUrls();
    expect(new Set(urls).size).toBe(urls.length);
    for (const p of BUSINESS_INFO.socialProfiles) {
      expect(p.url).toMatch(/^https:\/\/[a-z0-9.-]+\/\S+$/);
      expect(p.name.trim()).not.toBe('');
      expect(p.key).toMatch(/^[a-z]+$/);
    }
  });

  it('with no account there is nothing to list', () => {
    expect(socialProfileUrls({ ...BUSINESS_INFO, socialProfiles: [] })).toEqual([]);
    expect(sameAsUrls({ ...BUSINESS_INFO, socialProfiles: [], otherProfiles: [] })).toEqual([]);
  });
});

describe('the national address in the parts a postal address has', () => {
  it('is the same address as the one line the pages show', () => {
    const a = postalAddress();
    expect(a).toEqual({
      '@type': 'PostalAddress',
      streetAddress: '3261 جامعة الملك عبدالعزيز 104، حي جامعة الملك عبدالعزيز',
      addressLocality: 'جدة',
      postalCode: '22252',
      addressCountry: 'SA',
    });
    expect(BUSINESS_INFO.nationalAddress.ar.startsWith(`${a.streetAddress}، ${a.addressLocality} ${a.postalCode}`)).toBe(true);
  });
});
