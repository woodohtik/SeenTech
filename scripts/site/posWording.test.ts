import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-remove-pos-mens-tailoring-task.md, phase 7: a men's tailoring shop no longer starts with
// the selling screen, so the site does not promise one. Payment and invoices are part of the
// order; selling ready-made goods is said once, on the pricing page, for whoever needs it.
const page = (name: string) => readFileSync(`content/pages/${name}.md`, 'utf8');
const POS = 'نقطة البيع';

describe('the pages of the men\'s shop do not promise the selling screen', () => {
  it('the home page: payment and invoices, with the cloth stock', () => {
    const home = page('home');
    expect(home).not.toContain(POS);
    expect(home).toContain('ومراحل التفصيل والدفع والفواتير، وفوترة زاتكا مربوطة ومجربة.');
    expect(home).toContain('- **الدفع والفواتير ومخزون الأقمشة:** العربون والمتبقي والفاتورة من نفس الطلب، والمشتريات والموردين في نفس المكان.');
  });

  it('the pricing page: the same, and ready-made goods for whoever needs them', () => {
    const pricing = page('pricing');
    expect(pricing).not.toContain(POS);
    expect(pricing).toContain('والدفع والفواتير ومخزون الأقمشة، وأجور الخياطين، وبيع المنتجات الجاهزة لمن يحتاجه.');
    expect(pricing).toContain('999');
  });

  it('the about page', () => {
    const about = page('about');
    expect(about).not.toContain(POS);
    expect(about).toContain('ومراحل التفصيل والدفع والفواتير وفوترة زاتكا.');
    expect(about).toContain('- الدفع والفواتير ومخزون الأقمشة، وأجور الخياطين وصلاحيات الموظفين.');
  });

  it('the structured data of the application', () => {
    const jsonLd = readFileSync('scripts/site/jsonLd.ts', 'utf8');
    expect(jsonLd).not.toContain(POS);
    expect(jsonLd).toContain('ومراحل التفصيل والدفع والفواتير وفوترة زاتكا.');
  });
});

describe('the three men\'s tailoring software pages (seen-seo-fixes-2026-12-22-task.md, item 1)', () => {
  it('no «نقطة بيع» or «نقطة البيع»: the payment and invoices of the order, as on the home page', () => {
    for (const name of ['mens-tailoring-software', 'tailoring-software-riyadh', 'tailoring-software-jeddah']) {
      expect(page(name), name).not.toMatch(/نقطة ال?بيع/);
    }
    expect(page('mens-tailoring-software')).toContain('- **الدفع والفواتير ومخزون الأقمشة:** العربون والمتبقي والفاتورة من نفس الطلب، والمشتريات والموردين في نفس المكان.');
    for (const city of ['riyadh', 'jeddah']) expect(page(`tailoring-software-${city}`)).toContain('- الدفع والفواتير من نفس الطلب، ومخزون الأقمشة، وأجور الخياطين.');
  });
});

describe('the two waiting pages are as they were: their activity did not change', () => {
  it('the women\'s workshop and the curtains pages still name the selling screen', () => {
    expect(page('womens-tailoring-software')).toContain('- نفس نقطة البيع وفوترة زاتكا اللي في سين اليوم.');
    expect(page('curtains-upholstery-software')).toContain('- نقطة البيع وفوترة زاتكا.');
  });
});
