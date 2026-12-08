// The storage notice of the static pages (the blog and the site's pages): one
// honest line and «تمام». The pages React draws use ConsentBanner.tsx; both keep
// the choice under the same key and version (src/lib/consent.ts, held together by
// scripts/site/businessBlock.test.ts). No tool is loaded from here: the day one is
// added, this file has to ask first, and that test stops the build until it does.
(function () {
  var KEY = 'seen_consent';
  var VERSION = '2026-12-07';
  var bar = document.querySelector('[data-consent-banner]');
  if (!bar) return;

  function chosen() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || 'null');
      return !!(v && v.version === VERSION && v.choice);
    } catch (e) {
      return false;
    }
  }

  var ok = bar.querySelector('[data-consent-ok]');
  if (ok) ok.addEventListener('click', function () {
    if (!chosen()) {
      try {
        localStorage.setItem(KEY, JSON.stringify({ version: VERSION, at: new Date().toISOString(), choice: { analytics: false, marketing: false } }));
      } catch (e) { /* private mode: the notice shows again next visit */ }
    }
    bar.hidden = true;
  });

  // «إعدادات الكوكيز» in the footer opens it again.
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t && t.closest && t.closest('[data-cookie-settings]')) { bar.hidden = false; if (ok) ok.focus(); }
  });

  bar.hidden = chosen();
})();
