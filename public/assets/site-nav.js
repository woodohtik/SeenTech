// The site header's menu button on a phone (seen-site-chrome-unify-task.md, phase 1):
// the one header of every page (src/site/siteChrome.ts). The button opens and closes
// its .sc-nav and says so in aria-expanded; Esc or a press on one of its links closes
// it. A file of its own, not a script in the page: the CSP is script-src 'self'.
// Bound once on the document, so it also serves a header that React draws later
// (the policies' pages: src/components/public/SiteChrome.tsx).
(function () {
  if (window.__seenSiteNav) return;
  window.__seenSiteNav = true;

  function setOpen(nav, open) {
    nav.classList.toggle('open', open);
    var button = nav.querySelector('[data-sc-burger]');
    if (button) button.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var button = target.closest('[data-sc-burger]');
    if (button) {
      var nav = button.closest('.sc-nav');
      if (nav) setOpen(nav, !nav.classList.contains('open'));
      return;
    }
    var link = target.closest('.sc-links a');
    if (link) {
      var open = link.closest('.sc-nav');
      if (open) setOpen(open, false);
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    var navs = document.querySelectorAll('.sc-nav.open');
    for (var i = 0; i < navs.length; i++) {
      setOpen(navs[i], false);
      var button = navs[i].querySelector('[data-sc-burger]');
      if (button) button.focus();
    }
  });
})();
