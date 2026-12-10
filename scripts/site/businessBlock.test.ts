import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { blogConfig } from '../../content/blog.config';
import { BUSINESS_INFO } from '../../src/constants/businessInfo';
import { CONSENT_KEY, CONSENT_VERSION, OPTIONAL_TOOLS } from '../../src/lib/consent';
import { renderSiteFooter } from '../../src/site/siteChrome';
import { CONSENT_NOTICE_TEXT, renderBusinessBlock, renderConsentNotice } from './templates/businessBlock';

// seen-trust-compliance-task.md, phases 1 and 3; decision 17 of 7 December 2026.
const root = path.resolve(__dirname, '../..');

describe('who is behind Seen, under the static pages', () => {
  it('is written from businessInfo.ts: the name, the unified number, the address, and how to reach support', () => {
    const block = renderBusinessBlock();
    // The name alone heads the block (seen-home-order-login-polish-task.md, phase 6, item 4).
    expect(block).toContain('<p class="biz-name">شركة سين تكنولوجي</p>');
    expect(block).toContain(`<b>الرقم الوطني الموحد:</b> <span dir="ltr">${BUSINESS_INFO.unifiedNumber}</span>`);
    expect(block).toContain(BUSINESS_INFO.nationalAddress.ar);
    expect(block).toContain(`href="mailto:${BUSINESS_INFO.email}"`);
    expect(block).toContain('href="https://wa.me/966539997274"');
    // What is not known has no line.
    expect(block).not.toMatch(/الرقم الضريبي|توثيق المتجر|غير متوفر|null|undefined/);
  });

  it('links the four policies and «إعدادات الكوكيز»', () => {
    const block = renderBusinessBlock();
    for (const href of ['/privacy', '/terms', '/refund', '/cookies']) expect(block).toContain(`<a href="${href}">`);
    expect(block).toContain('<button type="button" data-cookie-settings>إعدادات الكوكيز</button>');
  });

  it('is in the footer the blog, the site pages and the 404 page share, and in the landing page', () => {
    expect(renderSiteFooter()).toContain(renderBusinessBlock());
    expect(renderSiteFooter()).toContain(renderConsentNotice());
    // seen-site-chrome-unify-task.md: the site's one footer (src/site/siteChrome.ts) carries it on every page, the home page's too.
    const home = readFileSync(path.join(root, 'scripts/site/templates/homePage.ts'), 'utf8');
    expect(home).toContain('${renderSiteFooter({ onHome: true })}');
    expect(readFileSync(path.join(root, 'src/site/siteChrome.ts'), 'utf8')).toContain('${renderBusinessBlock(undefined, lang)}');
    // The home page draws the app's own notice (ConsentBanner), not the static one.
    expect(renderSiteFooter({ onHome: true })).toContain(renderBusinessBlock());
    expect(renderSiteFooter({ onHome: true })).not.toContain('data-consent-banner');
    // No template writes the business's details by hand.
    for (const file of ['src/site/siteChrome.ts', 'scripts/site/templates/homePage.ts', 'scripts/blog/templates/shared.ts', 'scripts/site/templates/pageShell.ts', 'scripts/site/templates/notFoundPage.ts']) {
      const source = readFileSync(path.join(root, file), 'utf8');
      expect(source, file).not.toContain(BUSINESS_INFO.unifiedNumber);
      expect(source, file).not.toMatch(/سين تكنولوجي|الرياض، المملكة/);
    }
  });
});

describe('the storage notice of the static pages', () => {
  it('says the founder\'s line, starts hidden, and its script is a file of the site (no inline script)', () => {
    const notice = renderConsentNotice();
    expect(CONSENT_NOTICE_TEXT).toBe('نستخدم تخزيناً ضرورياً فقط لتشغيل الموقع: الدخول والإعدادات. لا نتتبّعك ولا نعرض إعلانات.');
    expect(notice).toContain(`<p>${CONSENT_NOTICE_TEXT}</p>`);
    expect(notice).toMatch(/<div class="seen-consent" role="region" aria-label="[^"]+" data-consent-banner hidden>/);
    expect(notice).toContain('<button type="button" data-consent-ok>تمام</button><a href="/cookies">التفاصيل</a>');
    expect(notice).toContain('<script src="/assets/consent.js" defer></script>');
    expect(notice).not.toMatch(/<script>(?!<)/);
  });

  it('keeps the choice under the same key and version as the app', () => {
    const script = readFileSync(path.join(root, 'public/assets/consent.js'), 'utf8');
    expect(script).toContain(`var KEY = '${CONSENT_KEY}';`);
    expect(script).toContain(`var VERSION = '${CONSENT_VERSION}';`);
    expect(script).not.toMatch(/createElement\(['"]script['"]\)|https?:\/\//);
  });

  it('no measurement or marketing tool is switched on: the day one is, the static pages must ask first', () => {
    // The static notice only says «we use what is necessary». Before an ID is set here
    // or a tool is added to OPTIONAL_TOOLS, public/assets/consent.js has to offer
    // accept and refuse, and the tool has to wait for a yes.
    expect([blogConfig.ga4MeasurementId, blogConfig.snapchatPixelId, blogConfig.metaPixelId]).toEqual(['', '', '']);
    expect(OPTIONAL_TOOLS).toEqual([]);
  });
});
