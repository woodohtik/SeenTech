document.addEventListener('click', function(e) {
  const link = e.target.closest('a');
  if (link) {
    // target="_parent" (or _blank/_top) marks a link that wants a REAL
    // top-level navigation out of this iframe's virtual router -- e.g. the
    // static /blog pages, which aren't SPA routes at all. Intercepting it
    // into navigate() anyway sent it through React Router instead, which
    // has no matching route and fell through to the login redirect.
    //
    // seen-referral-program-fix-unify-task.md: such a link that stays on this
    // site (href "/...") is still told to the parent, marked `hard`, so the
    // parent can put the referral code on it and then load it as a real page
    // -- the register buttons are _parent links, and leaving straight away
    // dropped ?ref=. Other sites' links and _blank stay the browser's.
    const target = link.getAttribute('target');
    const href = link.getAttribute('href');
    if (!href || !href.startsWith('/') || href.startsWith('//')) return;
    if (target && target !== '_self' && target !== '_parent' && target !== '_top') return;
    const hard = target === '_parent' || target === '_top';
    {
      e.preventDefault();
      // NOTE: srcDoc documents report location.origin as the literal string
      // "null" (about:srcdoc quirk in Chromium-based browsers), which would
      // make postMessage's targetOrigin check never match the real parent
      // origin and silently drop the message. '*' is safe here: the payload
      // is just a relative in-app path (no sensitive data), and the
      // parent-side listener already verifies event.source is this exact
      // iframe before acting on it.
      window.parent.postMessage({ type: 'NAVIGATE', path: href, hard: hard }, '*');
    }
  }
});

// LandingPage.tsx used to size this iframe with a fixed height:100vh --
// the page's real content (hero, stats, cards, FAQ, footer...) is always
// much taller than one viewport, so that fixed box made the IFRAME scroll
// internally while the outer app page stayed pinned at exactly one
// viewport height. Nested scroll regions like that are exactly what mobile
// Safari/Chrome handle worst (address-bar show/hide is tied to the outer
// page's scroll, which never happened; touch scroll landing on the inner
// box vs. the outer page is inconsistent) -- reported live as "not sized
// right" on mobile/tablet (2026-09-28). Reporting real content height and
// letting the parent size the iframe to match makes the outer page scroll
// naturally instead.
function reportHeight() {
  const height = document.documentElement.scrollHeight;
  window.parent.postMessage({ type: 'RESIZE', height }, '*');
}
window.addEventListener('load', reportHeight);
window.addEventListener('resize', reportHeight);
new ResizeObserver(reportHeight).observe(document.documentElement);
