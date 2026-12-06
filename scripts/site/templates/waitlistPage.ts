import { escapeHtml } from '../../blog/templates/shared';
import { renderSiteShell, type RenderedSitePage } from './pageShell';

/**
 * A waiting page: «سجل اهتمامك» (public/assets/lead-form.js sends it to
 * POST /api/leads; the success shows only after the server says ok).
 */
export function renderWaitlistPage(r: RenderedSitePage): string {
  const form = r.page.form!;
  const options = Object.entries(form.interests).map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join('');
  const middle = `<section id="register" aria-labelledby="register-h"><h2 id="register-h">${escapeHtml(form.heading)}</h2>
<form class="site-form" data-lead-kind="${escapeHtml(form.kind)}" novalidate>
  <div data-lead-fields>
    <div class="field"><label for="lead-name">اسم المحل</label><input id="lead-name" name="name" type="text" autocomplete="organization" required><span class="err">اكتب اسم المحل</span></div>
    <div class="field"><label for="lead-phone">الجوال</label><input id="lead-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="05XXXXXXXX" dir="ltr" required><span class="err">رقم جوال صحيح يبدأ بـ 05 و10 أرقام</span></div>
    <div class="field"><label for="lead-city">المدينة</label><input id="lead-city" name="city" type="text" autocomplete="address-level2" required><span class="err">اكتب المدينة</span></div>
    <div class="field"><label for="lead-interest">نوع الشغل</label><select id="lead-interest" name="interest" required><option value="">اختر نوع الشغل</option>${options}</select><span class="err">اختر نوع الشغل</span></div>
    <input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="lead-trap">
    <p class="lead-error" data-lead-error hidden role="alert">ما وصلنا تسجيلك. تأكد من الاتصال وجرّب مرة ثانية، وبياناتك باقية في الحقول.</p>
    <button type="submit" class="btn btn-cta"><span data-lead-label>${escapeHtml(r.page.cta)}</span><span data-lead-busy hidden>جارٍ الإرسال…</span></button>
    <p class="form-note">${escapeHtml(form.consent)} <a href="/privacy">سياسة الخصوصية</a></p>
  </div>
  <p class="success" data-lead-success role="status">${escapeHtml(form.success)}</p>
</form></section>`;
  return renderSiteShell(r, {
    headerButton: `<a class="btn btn-cta" href="#register" data-track="cta_page">${escapeHtml(r.page.cta)}</a>`,
    middle,
    scripts: '<script src="/assets/lead-form.js" defer></script>',
  });
}
