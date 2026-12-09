import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../blog/categories';
import { CLUSTER_PAGE, clusterBoxHtml, SITE_PAGES } from './clusterLinks';

// seen-seo-home-landing-pages-task.md, phase 5: every article carries a box
// under its intro that links to the page of its own category.
describe('cluster links', () => {
  it('every one of the eight categories has a page', () => {
    expect(CATEGORIES).toHaveLength(8);
    for (const c of CATEGORIES) expect(SITE_PAGES[CLUSTER_PAGE[c.slug]], c.slug).toBeTruthy();
  });

  it("the table is the task file's", () => {
    const path = (slug: string) => SITE_PAGES[CLUSTER_PAGE[slug]].path;
    expect(['management', 'orders', 'measurements'].map(path)).toEqual(Array(3).fill('/mens-tailoring-software'));
    expect(path('e-invoicing')).toBe('/zatca-e-invoicing');
    expect(['software', 'season'].map(path)).toEqual(['/', '/']);
    expect(path('womens')).toBe('/womens-tailoring-software');
    expect(path('curtains')).toBe('/curtains-upholstery-software');
  });

  it('the box asks the question and names the page it links to', () => {
    const html = clusterBoxHtml('e-invoicing');
    expect(html).toContain('تبي تشوف هذا على طلبات محلك؟');
    expect(html).toContain('<a href="/zatca-e-invoicing" data-track="cluster_link">فاتورة زاتكا لمحل الخياطة</a>');
    expect(clusterBoxHtml('no-such-category')).toBe('');
  });
});
