import { describe, expect, it } from 'vitest';
import { BUSINESS_INFO } from './businessInfo';
import { identityLine, identitySentence, postalAddress, siteHost, socialProfileUrls } from './businessIdentity';

// seen-geo-visibility-task.md, phase 1: who Seen is, said the same way to every
// reader -- a search engine, an AI assistant, a visitor. One company has the
// same name in Arabic; ours is told apart by its city and its unified number.
describe('who Seen is, in one line', () => {
  it('the sentence llms.txt and «عن سين» open with: the site, the company, its city, its unified number', () => {
    expect(identitySentence()).toBe('سين (seentech.io) نظام لإدارة محلات تفصيل الثياب في السعودية، من شركة سين تكنولوجي في جدة، الرقم الوطني الموحد 7055324813.');
  });

  it('the structured data\'s description', () => {
    expect(identityLine()).toBe('نظام سعودي لإدارة محلات تفصيل الثياب، من شركة سين تكنولوجي في جدة');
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
  it('only the account the founder has sent is written: X', () => {
    expect(socialProfileUrls()).toEqual(['https://x.com/getseentech']);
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
