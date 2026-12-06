// The home page's content is written inside #root of index.html, which is
// every route's file (seen-seo-home-landing-pages-task.md, phase 3). This
// runs before the first paint and marks <html data-app> when the page being
// opened is the app, not the home page: any address but "/", someone signed
// in (a saved Supabase session), or a sign-in coming back. With the mark the
// home page is hidden and the loading screen shows; without it the home page
// shows at once. React keeps the mark right afterwards (src/landing/landingGate.ts).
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
  if (app) document.documentElement.setAttribute('data-app', '');
})();
