import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUSINESS_INFO } from '../../src/constants/businessInfo';
import { identityLine, identitySentence, postalAddress, sameAsUrls, socialProfileUrls } from '../../src/constants/businessIdentity';
import { loadArticles } from '../blog/frontmatter';
import { renderSiteFooter } from '../../src/site/siteChrome';
import { renderSitePages } from './buildPages';
import { SITE_PAGES } from './clusterLinks';
import { buildHomeJsonLd, buildOrganizationJsonLd } from './jsonLd';
import { buildLlmsTxt } from './llmsTxt';
import { loadSitePages } from './pageContent';
import { renderBusinessBlock, renderSocialLinks } from './templates/businessBlock';
import { renderHomeLanding } from './templates/homePage';

// seen-geo-visibility-task.md, phases 1 and 3: «مين سين» is said the same way
// to every engine -- in the structured data, in llms.txt, on «عن سين» and
// under every page -- and all of it comes from src/constants/businessInfo.ts.
const NOW = new Date('2026-12-09T09:00:00Z');
const NONE = { ...BUSINESS_INFO, socialProfiles: [], otherProfiles: [] };

/** The accounts a piece of HTML links as the company's own (rel="me"). */
const meLinks = (html: string): string[] => [...html.matchAll(/<a href="([^"]+)"[^>]*\srel="me noopener"/g)].map((m) => m[1]);

describe('the Organization in the structured data', () => {
  const org = buildOrganizationJsonLd() as Record<string, any>;

  it('names the company, its other names, its unified number, its whole address and where it serves', () => {
    expect(org).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'سين',
      legalName: 'شركة سين تكنولوجي',
      alternateName: ['Seen', 'سين لإدارة محلات الخياطة'],
      description: 'نظام سعودي لإدارة محلات الملابس، تفصيل وجاهز، من شركة سين تكنولوجي في جدة',
      url: 'https://www.seentech.io/',
      logo: 'https://www.seentech.io/icon-512.png',
      email: 'info@seentech.io',
      identifier: { '@type': 'PropertyValue', propertyID: 'الرقم الوطني الموحد', value: '7055324813' },
      address: {
        '@type': 'PostalAddress',
        streetAddress: '3261 جامعة الملك عبدالعزيز 104، حي جامعة الملك عبدالعزيز',
        addressLocality: 'جدة',
        postalCode: '22252',
        addressCountry: 'SA',
      },
      areaServed: 'SA',
      sameAs: ['https://x.com/getseentech', 'https://www.linkedin.com/company/getseentech', 'https://www.crunchbase.com/organization/seen-seentech-io'],
    });
  });

  it('every value is businessInfo.ts\'s: change the file and the structured data follows', () => {
    expect(org.name).toBe(BUSINESS_INFO.siteName);
    expect(org.legalName).toBe(BUSINESS_INFO.legalName.ar);
    expect(org.alternateName).toEqual([...BUSINESS_INFO.alternateNames]);
    expect(org.description).toBe(identityLine());
    expect(org.email).toBe(BUSINESS_INFO.email);
    expect(org.identifier.value).toBe(BUSINESS_INFO.unifiedNumber);
    expect(org.address).toEqual(postalAddress());
    expect(org.sameAs).toEqual(sameAsUrls());
    const other = buildOrganizationJsonLd({ ...BUSINESS_INFO, unifiedNumber: '7000000000', socialProfiles: [{ key: 'x', name: 'X', url: 'https://x.com/other' }] }) as Record<string, any>;
    expect(other.identifier.value).toBe('7000000000');
    expect(other.sameAs).toEqual(['https://x.com/other', 'https://www.crunchbase.com/organization/seen-seentech-io']);
  });

  it('with no account there is no sameAs at all, not an empty list', () => {
    expect(buildOrganizationJsonLd(NONE)).not.toHaveProperty('sameAs');
  });

  it('is the home page\'s first block and the one «عن سين» carries', async () => {
    expect(buildHomeJsonLd()[0]).toEqual(org);
    const built = await renderSitePages('content/pages', 'content/blog', NOW);
    const about = built.pages.find((p) => p.key === 'about')!.html;
    const blocks = [...about.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    expect(blocks.find((b) => b['@type'] === 'Organization')).toEqual(org);
  });
});

describe('the official accounts under every page', () => {
  it('are the same list three times: businessInfo.ts, the structured data, the footer (Crunchbase in sameAs only)', () => {
    const footer = meLinks(renderBusinessBlock());
    expect(footer).toEqual(socialProfileUrls());
    expect([...footer, 'https://www.crunchbase.com/organization/seen-seentech-io']).toEqual((buildOrganizationJsonLd() as { sameAs: string[] }).sameAs);
    expect(footer).not.toContain('https://www.crunchbase.com/organization/seen-seentech-io');
    expect(footer).toEqual(BUSINESS_INFO.socialProfiles.map((p) => p.url));
    expect(footer.length).toBeGreaterThan(0);
  });

  it('each is a link a finger can press, opened in a new tab, named for a screen reader', () => {
    const html = renderSocialLinks();
    expect(html).toContain('<nav class="biz-social" aria-label="حسابات سين الرسمية">');
    for (const p of BUSINESS_INFO.socialProfiles) {
      expect(html).toContain(`<a href="${p.url}" target="_blank" rel="me noopener" aria-label="سين في ${p.name}">`);
    }
    expect(html.match(/<svg /g)).toHaveLength(BUSINESS_INFO.socialProfiles.length);
    expect(html).toContain('aria-hidden="true"');
  });

  it('an account with no drawing of its own shows its name instead of an empty link', () => {
    const html = renderSocialLinks([{ key: 'somewhere', name: 'Somewhere', url: 'https://somewhere.example/seen' }]);
    expect(html).toContain('<a href="https://somewhere.example/seen" target="_blank" rel="me noopener" aria-label="سين في Somewhere">Somewhere</a>');
  });

  it('with no account nothing is drawn: no empty row', () => {
    expect(renderSocialLinks([])).toBe('');
    expect(renderBusinessBlock(NONE)).not.toContain('biz-social');
    expect(meLinks(renderBusinessBlock(NONE))).toEqual([]);
  });

  it('the home page, the site\'s pages and the blog all carry them', async () => {
    const built = await renderSitePages('content/pages', 'content/blog', NOW);
    for (const html of [renderHomeLanding(built.home), ...built.pages.map((p) => p.html), renderSiteFooter()]) {
      expect(meLinks(html)).toEqual(socialProfileUrls());
    }
    // The footer's styles come with it on every page (src/site/siteChrome.ts): without this rule the row sat at the page's edge.
    expect(renderHomeLanding(built.home)).toContain('.sc-foot .biz-social{display:flex;flex-wrap:wrap;gap:8px;justify-content:center');
    expect(built.pages[0].html).toContain('.sc-foot .biz-social{display:flex;flex-wrap:wrap;gap:8px;justify-content:center');
  });
});

describe('llms.txt', () => {
  const pages = loadSitePages('content/pages', 'content/blog');
  const txt = buildLlmsTxt(pages, loadArticles('content/blog', NOW));
  const lines = txt.split('\n');

  it('its first paragraph says who Seen is: the company\'s name and its unified number', () => {
    expect(lines.slice(0, 3)).toEqual(['# سين', '', `> ${identitySentence()}`]);
    expect(lines[2]).toContain('شركة سين تكنولوجي');
    expect(lines[2]).toContain('7055324813');
  });

  it('the rest is as it was: the line saying what Seen does, then the pages', () => {
    expect(lines.slice(3, 7)).toEqual(['', pages.find((p) => p.kind === 'home')!.description, '', '## صفحات الموقع']);
  });

  it('ends with «روابط»: the official accounts, each by its name', () => {
    const at = lines.indexOf('## روابط');
    expect(at).toBeGreaterThan(lines.indexOf('## صفحات الموقع'));
    expect(lines.slice(at + 2).filter(Boolean)).toEqual(BUSINESS_INFO.socialProfiles.map((p) => `- [سين في ${p.name}](${p.url})`));
    expect(txt.endsWith('\n')).toBe(true);
  });

  it('with no account there is no «روابط» section', () => {
    expect(buildLlmsTxt(pages, [], NONE)).not.toContain('## روابط');
  });
});

describe('«عن سين»', () => {
  it('opens with the same sentence, and never names another company', () => {
    const about = loadSitePages('content/pages', 'content/blog').find((p) => p.path === SITE_PAGES.about.path)!;
    expect(about.intro!.startsWith(identitySentence())).toBe(true);
    const file = readFileSync('content/pages/about.md', 'utf8');
    expect(file).not.toMatch(/seen\.technology|نيويورك|وكالة/);
  });
});
