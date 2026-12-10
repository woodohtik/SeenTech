import React, { useCallback } from 'react';
import { openConsentSettings } from '../../lib/consent';
import { openWhatsApp } from '../../utils/whatsapp';
import { renderSiteFooter, renderSiteHeader, SITE_CHROME_CSS, type SiteCurrent, type SiteLang } from '../../site/siteChrome';

/**
 * The site's header and footer around a page that React draws (the four policies;
 * seen-site-chrome-unify-task.md, phase 3, decision 4): the same strings as every
 * static page (src/site/siteChrome.ts), not a second copy of them.
 *
 * dangerouslySetInnerHTML is safe here: the HTML is fixed, written in the code
 * (siteChrome.ts and the business's details in src/constants), and nothing in it
 * comes from a visitor, a link or the database.
 *
 * What the static pages do with scripts is done here:
 * - the menu button: /assets/site-nav.js (index.html loads it) when it is there, or here;
 * - «إعدادات الكوكيز»: openConsentSettings();
 * - the support WhatsApp line: openWhatsApp, as BusinessFooter did.
 */
export default function SiteChrome({ lang, current = 'legal', children }: { lang: SiteLang; current?: SiteCurrent; children: React.ReactNode }) {
  const onClick = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    const burger = target.closest('[data-sc-burger]');
    if (burger) {
      if ((window as unknown as { __seenSiteNav?: boolean }).__seenSiteNav) return;
      const nav = burger.closest('.sc-nav');
      const open = !nav?.classList.contains('open');
      nav?.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', String(open));
      return;
    }
    if (target.closest('[data-cookie-settings]')) { openConsentSettings(); return; }
    // The support number in the business's lines: in the app it opens through openWhatsApp, as BusinessFooter did.
    const whatsapp = target.closest<HTMLAnchorElement>('.biz a[data-whatsapp]');
    if (whatsapp) {
      event.preventDefault();
      openWhatsApp({ phone: whatsapp.textContent ?? '', message: '', kind: 'internal' });
    }
  }, []);

  return (
    <div className="seen-site" onClick={onClick}>
      <style>{SITE_CHROME_CSS}</style>
      <div dangerouslySetInnerHTML={{ __html: renderSiteHeader({ current, onHome: false, lang }) }} style={{ display: 'contents' }} />
      {children}
      <div dangerouslySetInnerHTML={{ __html: renderSiteFooter({ onHome: false, lang, staticPage: false }) }} style={{ display: 'contents' }} />
    </div>
  );
}
