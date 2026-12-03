/*
 * Loaded into the app's service worker (vite.config.ts, workbox.importScripts).
 * seen-update-delivery-fix-task.md, phases 0.5 and 5.
 *
 * A new worker waits until the app finds the screen safe (updateManager.ts
 * posts SKIP_WAITING); nothing here takes over or reloads a window.
 */

// Permanent: the old on-demand code cache may hold an HTML page stored as a
// code file (a missing file used to come back as index.html). Its successor
// is seen-on-demand-chunks-v2, which keeps only real JavaScript. The
// seen-rescue mark is left over from the one-time rescue release (22 Nov -
// 3 Dec 2026) and is no longer read.
self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([
    caches.delete('seen-on-demand-chunks').catch(() => false),
    caches.delete('seen-rescue').catch(() => false),
  ]));
});
