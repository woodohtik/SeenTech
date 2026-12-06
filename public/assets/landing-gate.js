// The home page's content is written inside #root of index.html, which is
// every route's file (seen-seo-home-landing-pages-task.md, phase 3). This
// runs before the first paint and marks <html data-app> when the page being
// opened is the app, not the home page: any address but "/", someone signed
// in (a saved Supabase session), or a sign-in coming back. With the mark the
// home page is hidden and the loading screen shows; without it the home page
// shows at once. React keeps the mark right afterwards (src/landing/landingGate.ts).
//
// A referral link ("/?ref=S0E0001"): the code goes onto the page's sign-up
// buttons as soon as they exist, so a button pressed before the app has
// started still carries it (seen-referral-program-fix-unify-task.md).
(function () {
  var app = location.pathname !== '/' ||
    /(access_token|refresh_token|error_description)=/.test(location.hash) ||
    /[?&]code=/.test(location.search);
  try {
    for (var i = 0; !app && i < localStorage.length; i++) {
      var key = localStorage.key(i) || '';
      app = key.indexOf('sb-') === 0 && /-auth-token$/.test(key);
    }
  } catch (e) { /* no storage: a visitor */ }
  if (app) { document.documentElement.setAttribute('data-app', ''); return; }
  var ref = '';
  try { ref = decodeURIComponent((/[?&]ref=([^&#]*)/.exec(location.search) || [])[1] || '').trim().toUpperCase(); } catch (e) { /* not a code */ }
  if (!/^[SP][0-9A-F]{6}$/.test(ref)) return;
  document.addEventListener('DOMContentLoaded', function () {
    var links = document.querySelectorAll('#seen-landing a[href="/login?view=register"]');
    for (var j = 0; j < links.length; j++) links[j].setAttribute('href', '/login?view=register&ref=' + ref);
  });
})();
