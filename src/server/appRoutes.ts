/**
 * The addresses that open the app (seen-seo-geo-final-gaps-task.md, phase 1):
 * "/" and every address whose first part is in this list. The app's page
 * (index.html) answers these; any other address that is not a file is a real
 * 404 with the 404 page -- before, every wrong link came back as the home page
 * with 200, and a search engine could index it as a copy of the home page.
 *
 * The list is the first part of every <Route path> in src/App.tsx, nested
 * routes under their parent ("/admin/*" holds "/audit": the part is "admin").
 * scripts/app-routes.test.ts reads App.tsx and fails when a route is added
 * there without its first part here, and when the rewrite in vercel.json is
 * not the one this list makes: a new screen cannot come back as 404.
 */
export const APP_ROUTE_PARTS = [
  '403', 'admin', 'billing', 'cookies', 'customers', 'd', 'dashboard', 'inventory', 'invoice-test', 'login', 'measurements', 'my-work',
  'onboarding', 'orders', 'p', 'partner', 'privacy', 'q', 'quotes', 'referral', 'refund', 'reports', 'reset-password',
  'sales', 'settings', 'setup', 'start', 'suppliers', 'terms', 'track',
] as const;

const PARTS: ReadonlySet<string> = new Set(APP_ROUTE_PARTS);

/** An address the app's page answers: the root, or one whose first part is the app's. */
export const isAppPath = (requestPath: string): boolean => {
  const first = requestPath.split('/').filter(Boolean)[0];
  return first === undefined || PARTS.has(first);
};

/**
 * The `source` of the rewrite to /index.html in vercel.json: the list's parts,
 * each alone or followed by more of the address, and not an address that names
 * a file (.txt, .xml, .json -- src/server/missingFile.ts). "/" needs no
 * rewrite: it is index.html itself.
 */
export const appRewriteSource = (): string => `/((?!.*\\.(?:txt|xml|json)$)(?:${APP_ROUTE_PARTS.join('|')})(?:/.*)?)`;
