import { blogConfig } from '../../../content/blog.config';
import { escapeHtml } from '../../blog/templates/shared';
import { SITE_PAGES } from '../clusterLinks';
import type { HomeLanding } from '../homeContent';
import { SITE_PRICE_SAR } from '../sitePrice';
import { BADGE_ICONS, CHECK, GIFT, INDUSTRY_IMAGES, PAUSE, PLAY, SOLUTION_ICONS, USER, WHY_ICONS, dashboardMock } from './homeParts';
import { LANDING_CSS } from './landingCss';
import type { RenderedHome, RenderedSitePage } from './pageShell';

/**
 * The home page (seen-seo-home-landing-pages-task.md, phase 3, and
 * seen-landing-restore-design-task.md): the old landing page's design -- the
 * facts bar, the problems, the shop's screen, the kinds of work, «لماذا
 * سين», the steps, the price card, the security badges -- carrying the SEO
 * text: one H1, the four sections' headings in their order, the questions.
 * Written into index.html at build time (scripts/site/viteHomePlugin.ts) and
 * shown without an iframe (src/components/LandingPage.tsx). Its CSS
 * (landingCss.ts) is scoped under .seen-landing, so it does not touch the
 * app. index.html is every route's file, so nothing here downloads while
 * hidden: the fonts are the app's own, the pictures are lazy, and the video
 * (6.7 MB) starts only when the page is shown (src/landing/landingGate.ts).
 *
 * All of its text is in the page without JavaScript. A block marked .reveal
 * fades in as it is reached, and is hidden before that only once the script
 * has said so on the container (src/landing/reveal.ts).
 */

const REGISTER = '/login?view=register';
/** The H1's last words take the gradient, as the old design's did; the H1's text is the page's, whole. */
const H1_ACCENT = 'في السعودية';

/** The landing form's activities: the values POST /api/leads accepts (src/server/leads.ts ACTIVITY). */
const ACTIVITIES = ['خياطة رجالية', 'خياطة نسائية', 'كنب وستائر', 'محل أقمشة', 'ملابس متخصصة'];

function demoForm(): string {
  return `<section class="sec surface-2" id="demo">
  <div class="wrap"><div class="cta-band reveal"><div class="cta-grid">
    <div>
      <p class="cta-title">جرّب سين، وإذا ما حسّيت الفرق لا تكمل</p>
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

/** A section's head: the small label over it, its H2, and the line under it. */
function head(kicker: string, heading: string, lead?: string): string {
  return `<div class="sec-head center reveal"><span class="kicker"><span class="tick"></span> ${kicker}</span><h2>${escapeHtml(heading)}</h2>${lead ? `<p>${escapeHtml(lead)}</p>` : ''}</div>`;
}

function industries(home: HomeLanding): string {
  const cards = home.industries.items.map((item, i) => {
    const available = item.status === 'available';
    const inner = `<div class="iph"><img src="/assets/${INDUSTRY_IMAGES[i]}" alt="" width="520" height="340" loading="lazy"><span class="chip${available ? ' on' : ''}">${available ? 'متاح الآن' : 'قريباً'}</span><span class="ititle">${escapeHtml(item.name)}</span></div><div class="icap">${escapeHtml(item.text)}${item.link ? `<b>${available ? 'تفاصيل البرنامج' : 'سجل اهتمامك'}</b>` : ''}</div>`;
    return item.link ? `<a class="icard" href="${item.link}" data-page>${inner}</a>` : `<div class="icard">${inner}</div>`;
  }).join('');
  return `<section class="sec" id="industries"><div class="wrap">
${head('لمن سين', home.industries.title, home.industries.lead)}
<div class="ind reveal">${cards}</div>
</div></section>`;
}

function pricing(r: RenderedSitePage, home: HomeLanding, html: RenderedHome, cta: string): string {
  return `<section class="sec surface-2" id="pricing"><div class="wrap">
${head('السعر', r.sections[3].heading)}
<p class="price-lead">${pageLinks(html.priceLeadHtml)}</p>
<div class="price-card reveal">
<div class="amount">${r.page.price ?? SITE_PRICE_SAR} <small>ريال بالسنة</small></div>
<span class="first">${escapeHtml(home.pricing.badge)}</span>
<ul>${home.pricing.points.map((point) => `<li>${escapeHtml(point)}</li>`).join('')}</ul>
<a href="${REGISTER}" class="btn btn-cta" data-track="cta_price">${cta}</a>
<p class="fine">${escapeHtml(home.pricing.fine)} <a href="${SITE_PAGES.pricing.path}" data-page>تفاصيل الأسعار</a></p>
</div>
</div></section>`;
}

export function renderHomeLanding(r: RenderedSitePage): string {
  const { page } = r;
  const home = page.home;
  const html = r.home;
  // The build's checks stop a home page without these long before here (scripts/site/homeContent.ts).
  if (!home || !html) throw new Error('home.md: the home page\'s own fields are missing');
  const cta = escapeHtml(page.cta);
  const h1 = page.h1.endsWith(H1_ACCENT) ? `${escapeHtml(page.h1.slice(0, -H1_ACCENT.length))}<span class="grad">${H1_ACCENT}</span>` : escapeHtml(page.h1);
  const [problems, features, steps] = html.items;
  const faq = r.faq.map((f) => `<details class="q"><summary>${escapeHtml(f.q)}</summary><div class="a">${pageLinks(f.aHtml)}</div></details>`).join('');
  const pages = Object.values(SITE_PAGES).filter((p) => p.kind !== 'home').map((p) => `<a href="${p.path}" data-page>${escapeHtml(p.name)}</a>`).join('');
  // The site publishes no WhatsApp number yet (content/blog.config.ts): until it does, the link asks through the form.
  const whatsapp = blogConfig.whatsappNumber ? `https://wa.me/${blogConfig.whatsappNumber}` : '#demo';
  return `<div id="seen-landing" class="seen-landing" lang="ar" dir="rtl">
<style>${LANDING_CSS}</style>
<a class="skip" href="#main">تخطَّ إلى المحتوى</a>
<header>
  <div class="wrap"><nav class="nav" id="nav" aria-label="الرئيسية">
    <a class="logo" href="#top"><span class="lmark"><img src="/assets/logo-with-text.png" alt="سين" width="57" height="56" loading="lazy"></span></a>
    <div class="nav-links"><a href="#problem">المشكلة</a><a href="#solution">الحل</a><a href="#industries">لمن سين</a><a href="#how">كيف نبدأ</a><a href="#pricing">السعر</a><a href="#faq">أسئلة</a><a href="/blog/" data-page>المدونة</a></div>
    <div class="nav-cta">
      <a href="/partner/login" class="btn-login btn-partner" aria-label="برنامج الشركاء" title="برنامج الشركاء">${GIFT}</a>
      <a href="/login" class="btn-login">${USER} تسجيل الدخول</a>
      <button class="burger" id="burger" type="button" aria-label="القائمة" aria-expanded="false"><span></span><span></span><span></span></button>
    </div>
  </nav></div>
</header>
<main id="main" tabindex="-1">
<section class="hero" id="top">
  <video muted loop playsinline preload="none" data-hero-video><source src="/assets/hero-tailor.mp4" type="video/mp4"></video>
  <div class="ov1"></div><div class="ov2"></div>
  <div class="hero-inner">
    <span class="eyebrow">${escapeHtml(home.slogan)}</span>
    <h1>${h1}</h1>
    <p class="sub">${pageLinks(r.introHtml)}</p>
    <div class="hero-actions"><a href="${REGISTER}" class="btn btn-cta" data-track="cta_hero">${cta}</a><a href="#dashboard" class="btn btn-ghost on-dark"><span aria-hidden="true">▶</span> ${escapeHtml(home.heroSecond)}</a></div>
    <p class="reassure">${html.heroNoteHtml}</p>
  </div>
  <button type="button" class="hero-video-btn" data-hero-video-toggle data-pause-label="إيقاف الفيديو" data-play-label="تشغيل الفيديو" aria-label="إيقاف الفيديو" hidden>${PAUSE}${PLAY}</button>
  <a class="scrollcue" href="#problem" aria-label="مرر للأسفل"><span></span></a>
</section>
<div class="statbar"><div class="wrap"><div class="row reveal">${home.facts.map((f) => `<div class="statcell"><div class="n"><b>${escapeHtml(f.value)}</b></div><div class="l">${escapeHtml(f.label)}</div></div>`).join('')}</div></div></div>
<section class="sec" id="problem"><div class="wrap">
${head('المشكلة', r.sections[0].heading, home.leads.problem)}
<div class="problem-list reveal">${problems.map((item, i) => `<div class="problem-item"><div class="pnum" aria-hidden="true">0${i + 1}</div><div class="ptext"><h3>${pageLinks(item.titleHtml)}</h3><p>${pageLinks(item.textHtml)}</p></div></div>`).join('')}</div>
</div></section>
<section class="sec surface-2" id="solution"><div class="wrap">
${head('الحل', r.sections[1].heading, home.leads.solution)}
${dashboardMock()}
<p class="dash-cap">${escapeHtml(home.dashboardNote)}</p>
<div class="grid-3">${features.map((item, i) => `<div class="card"><div class="ic sky">${SOLUTION_ICONS[i]}</div><h3>${pageLinks(item.titleHtml)}</h3><p>${pageLinks(item.textHtml)}</p></div>`).join('')}</div>
</div></section>
<section class="midcta"><div class="wrap"><div class="inner reveal"><p class="midcta-title">${escapeHtml(home.midcta)}</p><a href="${REGISTER}" class="btn btn-cta" data-track="cta_mid">${cta}</a></div></div></section>
${industries(home)}
<section class="sec surface-2" id="why"><div class="wrap">
${head('لماذا سين', home.why.title, home.why.lead)}
<div class="why reveal">${home.why.items.map((item, i) => `<div class="f"><div class="ic">${WHY_ICONS[i]}</div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.text)}</p></div>`).join('')}</div>
</div></section>
<section class="sec" id="how"><div class="wrap">
${head('كيف نبدأ', r.sections[2].heading, home.leads.how)}
<div class="steps">${steps.map((item, i) => `<div class="step reveal"><div class="sn">${i + 1}</div><div><h3>${pageLinks(item.titleHtml)}</h3><p>${pageLinks(item.textHtml)}</p></div></div>`).join('')}</div>
</div></section>
${pricing(r, home, html, cta)}
<section class="sec" id="security"><div class="wrap">
${head('الأمان', home.security.title, home.security.lead)}
<div class="trust reveal">${home.security.badges.map((badge, i) => `<div class="badge"><div class="ic">${BADGE_ICONS[i]}</div><div><b>${escapeHtml(badge.title)}</b><span>${escapeHtml(badge.text)}</span></div></div>`).join('')}</div>
</div></section>
${demoForm()}
<section class="sec" id="faq"><div class="wrap">
${head('أسئلة شائعة', 'أسئلة شائعة', home.leads.faq)}
<div class="faq reveal">${faq}</div>
</div></section>
</main>
<footer>
  <div class="wrap">
    <div class="foot">
      <a class="logo" href="#top"><span class="lmark"><img src="/assets/logo-with-text.png" alt="سين" width="57" height="56" loading="lazy" style="filter:brightness(0) invert(1)"></span></a>
      <div class="foot-links">
        <a href="#solution">الحل</a><a href="#industries">لمن سين</a><a href="#pricing">السعر</a><a href="#faq">أسئلة</a><a href="/blog/" data-page>المدونة</a>
        <a href="/privacy">سياسة الخصوصية</a><a href="/terms">شروط الاستخدام</a><a href="/partner/login">برنامج الشركاء</a>
        <a href="mailto:info@seentech.io">info@seentech.io</a><a href="${whatsapp}">تواصل عبر واتساب</a>
      </div>
    </div>
    <div class="foot-pages">${pages}</div>
    <div class="copy">© 2026 سين · شركة سين تكنولوجي، جدة، المملكة العربية السعودية</div>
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
