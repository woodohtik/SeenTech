import { escapeHtml } from '../../blog/templates/shared';
import { SITE_PAGES } from '../clusterLinks';
import { LANDING_CSS } from './landingCss';
import type { RenderedSitePage } from './pageShell';

/**
 * The home page's content (seen-seo-home-landing-pages-task.md, phase 3):
 * the new text -- one H1, the four sections, the five questions -- in the
 * landing page's own design, written into index.html at build time
 * (scripts/site/viteHomePlugin.ts) and shown without an iframe
 * (src/components/LandingPage.tsx). Its CSS (landingCss.ts) is scoped under
 * .seen-landing, so it does not touch the app. index.html is every route's
 * file, so nothing here downloads while hidden: the fonts are the app's own,
 * the logos are lazy, and the video (6.7 MB) starts only when the page is
 * shown (src/landing/landingGate.ts).
 */

const REGISTER = '/login?view=register';
const GIFT = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"></rect><path d="M12 8v13"></path><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"></path><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"></path></svg>';
const USER = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.4"></circle><path d="M5.5 20c0-3.7 3-5.7 6.5-5.7s6.5 2 6.5 5.7"></path></svg>';
const CHECK = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

/** The landing form's activities: the values POST /api/leads accepts (src/server/leads.ts ACTIVITY). */
const ACTIVITIES = ['خياطة رجالية', 'خياطة نسائية', 'كنب وستائر', 'محل أقمشة', 'ملابس متخصصة'];

function demoForm(): string {
  return `<section class="sec surface-2" id="demo">
  <div class="wrap"><div class="cta-band"><div class="cta-grid">
    <div>
      <p class="cta-title">جرّب سين — وإذا ما حسّيت الفرق، لا تكمل</p>
      <p>احجز عرضاً سريعاً، ونرتّب لك بداية لمحلك بضمان. بدون بطاقة ائتمانية.</p>
    </div>
    <div>
      <form class="form" id="leadForm" novalidate data-lead-kind="landing_demo">
        <div id="formFields" data-lead-fields>
          <div class="field"><label for="name">الاسم</label><input id="name" name="name" type="text" autocomplete="name" required><span class="err">رجاءً اكتب اسمك</span></div>
          <div class="field"><label for="phone">رقم الجوال</label><input id="phone" name="phone" type="tel" inputmode="numeric" required placeholder="05XXXXXXXX" dir="ltr"><span class="err">رقم جوال صحيح يبدأ بـ 05 و10 أرقام</span></div>
          <div class="field"><label for="activity">نوع النشاط</label><select id="activity" name="activity" required><option value="">اختر نشاطك…</option>${ACTIVITIES.map((a) => `<option>${a}</option>`).join('')}</select><span class="err">رجاءً اختر نوع النشاط</span></div>
          <input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="lead-trap">
          <p class="lead-error" data-lead-error hidden role="alert">ما وصلنا طلبك. تأكد من الاتصال وجرّب مرة ثانية، وبياناتك باقية في الحقول.</p>
          <button type="submit" class="btn btn-cta"><span data-lead-label>احجز العرض</span><span data-lead-busy hidden>جارٍ الإرسال…</span></button>
          <p class="form-note">بإرسال النموذج توافق أن نتواصل معك على جوالك بخصوص طلبك. <a href="/privacy">سياسة الخصوصية</a></p>
        </div>
        <div class="success" id="success" data-lead-success>
          <div class="ok">${CHECK}</div>
          <h3>تم استلام طلبك ✦</h3>
          <p style="color:var(--gray);margin-top:8px">بنتواصل معك قريباً لترتيب العرض والتجربة.</p>
        </div>
      </form>
    </div>
  </div></div></div>
</section>`;
}

/** A link written in the text opens as a real page load: the pages it names are static, not the app's routes. */
const pageLinks = (html: string) => html.replace(/<a href="\//g, '<a data-page href="/');

export function renderHomeLanding(r: RenderedSitePage): string {
  const { page } = r;
  const cta = escapeHtml(page.cta);
  const nav = ['المشكلة', 'الحل', 'كيف يعمل'].map((label, i) => (r.sections[i] ? `<a href="#${r.sections[i].id}">${label}</a>` : '')).join('');
  const last = r.sections.length - 1;
  const sections = r.sections.map((s, i) => `<section class="sec${i % 2 ? ' surface-2' : ''}" id="${s.id}">
  <div class="wrap">
    <div class="sec-head center"><h2>${escapeHtml(s.heading)}</h2></div>
    <div class="sec-body">${pageLinks(s.html)}${i === last ? `<p class="sec-cta"><a href="${REGISTER}" class="btn btn-cta" data-track="cta_price">${cta}</a></p>` : ''}</div>
  </div>
</section>`).join('\n');
  const faq = r.faq.map((f) => `<details class="q"><summary>${escapeHtml(f.q)}</summary><div class="a">${pageLinks(f.aHtml)}</div></details>`).join('');
  const pages = Object.values(SITE_PAGES).filter((p) => p.kind !== 'home').map((p) => `<a href="${p.path}" data-page>${escapeHtml(p.name)}</a>`).join('');
  return `<div id="seen-landing" class="seen-landing" lang="ar" dir="rtl">
<style>${LANDING_CSS}</style>
<header>
  <div class="wrap"><nav class="nav" id="nav" aria-label="الرئيسية">
    <a class="logo" href="#top"><span class="lmark"><img src="/assets/logo-with-text.png" alt="سين" loading="lazy"></span></a>
    <div class="nav-links">${nav}<a href="#faq">أسئلة</a><a href="/blog/" data-page>المدونة</a><a href="/partner/login">برنامج الشركاء</a></div>
    <div class="nav-cta">
      <a href="/partner/login" class="btn-login btn-partner" title="برنامج الشركاء">${GIFT}<span class="partner-label">برنامج الشركاء</span></a>
      <a href="/login" class="btn-login">${USER} تسجيل الدخول</a>
      <button class="burger" id="burger" type="button" aria-label="القائمة" aria-expanded="false"><span></span><span></span><span></span></button>
    </div>
  </nav></div>
</header>
<section class="hero" id="top">
  <video muted loop playsinline preload="none" data-hero-video><source src="/assets/hero-tailor.mp4" type="video/mp4"></video>
  <div class="ov1"></div><div class="ov2"></div>
  <div class="hero-inner">
    <h1>${escapeHtml(page.h1)}</h1>
    <p class="sub">${pageLinks(r.introHtml)}</p>
    <div class="hero-actions"><a href="${REGISTER}" class="btn btn-cta" data-track="cta_hero">${cta}</a></div>
  </div>
</section>
${sections}
${demoForm()}
<section class="sec" id="faq">
  <div class="wrap">
    <div class="sec-head center" style="margin-bottom:36px"><h2>أسئلة شائعة</h2></div>
    <div class="faq">${faq}</div>
  </div>
</section>
<footer>
  <div class="wrap">
    <div class="foot">
      <a class="logo" href="#top"><span class="lmark"><img src="/assets/logo-swoosh.png" alt="سين" loading="lazy" style="filter:brightness(0) invert(1)"></span></a>
      <div class="foot-links">
        <a href="/blog/" data-page>المدونة</a>${pages}
        <a href="/privacy">سياسة الخصوصية</a><a href="/terms">شروط الاستخدام</a>
        <a href="mailto:info@seentech.io">info@seentech.io</a>
      </div>
    </div>
    <div class="copy">© 2026 سين · سين تكنولوجي، جدة</div>
  </div>
</footer>
<div class="mobile-cta"><a href="${REGISTER}" class="btn btn-cta" data-track="cta_sticky">${cta}</a></div>
</div>`;
}

const FONT_FACES = [['Tajawal', 'Tajawal-Bold', 700], ['Tajawal', 'Tajawal-ExtraBold', 800], ['Tajawal', 'Tajawal-Black', 900],
  ['IBM Plex Sans Arabic', 'IBMPlexSansArabic-Regular', 400], ['IBM Plex Sans Arabic', 'IBMPlexSansArabic-Medium', 500], ['IBM Plex Sans Arabic', 'IBMPlexSansArabic-SemiBold', 600]]
  .map(([family, file, weight]) => `@font-face{font-family:"${family}";src:url("/fonts/${file}.woff2") format("woff2");font-weight:${weight};font-display:swap}`).join('');

/** The home page alone in a document, for the pages screen's preview (the site writes it into index.html instead). */
export function homePreviewDocument(r: RenderedSitePage): string {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(r.page.title)}</title><style>${FONT_FACES}body{margin:0}</style></head><body>${renderHomeLanding(r)}</body></html>`;
}
