import { describe, expect, it } from 'vitest';
import { BUSINESS_INFO, supportPhoneDigits } from './businessInfo';
import { businessHeading, businessLines, LEGAL_LINKS } from './businessLines';
import { SUPPORT_EMAIL, SUPPORT_WHATSAPP } from './support';

// seen-trust-compliance-task.md, phase 1; the values are section 1 of the final texts.
describe('the business behind Seen', () => {
  it('is written once: the support constants read it', () => {
    expect(SUPPORT_EMAIL).toBe(BUSINESS_INFO.email);
    expect(SUPPORT_WHATSAPP).toBe('+966539997274');
    expect(supportPhoneDigits()).toBe('966539997274');
  });

  it('has the name and the city of the commercial register', () => {
    expect(BUSINESS_INFO.legalName.ar).toBe('شركة سين تكنولوجي');
    expect(BUSINESS_INFO.unifiedNumber).toBe('7055324813');
    expect(BUSINESS_INFO.city.ar).toBe('جدة');
    expect(BUSINESS_INFO.nationalAddress.ar).toContain('جدة 22252-7578');
    // The name alone: the kind of company is written nowhere (seen-home-order-login-polish-task.md, phase 6, item 4).
    expect(businessHeading('ar')).toBe('شركة سين تكنولوجي');
    expect(businessHeading('en')).toBe('Seen Technology Company');
    expect(businessHeading('ur')).toBe('سین ٹیکنالوجی کمپنی');
    expect('entityType' in BUSINESS_INFO).toBe(false);
  });

  it.each(['ar', 'en', 'ur'] as const)('in %s a detail that is not known has no line', (lang) => {
    const keys = businessLines(lang).map((l) => l.key);
    expect(keys).toEqual(['unified', 'address', 'email', 'phone', 'hours']);
    for (const line of businessLines(lang)) expect(`${line.label}${line.value}`).not.toMatch(/null|undefined|غير متوفر/);
  });

  it('a detail shows the day it is known', () => {
    const later = { ...BUSINESS_INFO, vatNumber: '300000000000003', storeVerificationUrl: 'https://example.test/verify' };
    expect(businessLines('ar', later).map((l) => l.key)).toEqual(['unified', 'vat', 'address', 'email', 'phone', 'hours', 'verified']);
    expect(businessLines('ar', { ...BUSINESS_INFO, supportPhone: null, email: null }).map((l) => l.key)).toEqual(['unified', 'address', 'hours']);
  });

  it('the links under a page are the four policies', () => {
    for (const lang of ['ar', 'en', 'ur'] as const) expect(LEGAL_LINKS[lang].map((l) => l.href)).toEqual(['/privacy', '/terms', '/refund', '/cookies']);
  });
});
