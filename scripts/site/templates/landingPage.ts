import { escapeHtml } from '../../blog/templates/shared';
import { renderSiteShell, signupHref, type RenderedSitePage } from './pageShell';

/** A landing page: its button opens the sign-up screen, at the top and after the sections. */
export function renderLandingPage(r: RenderedSitePage): string {
  const button = (track: string) => `<a class="btn btn-cta" href="${signupHref(r.page)}" data-track="${track}">${escapeHtml(r.page.cta)}</a>`;
  return renderSiteShell(r, { headerButton: button('cta_page'), middle: `<p>${button('cta_page_end')}</p>` });
}
