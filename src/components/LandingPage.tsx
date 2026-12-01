import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import htmlContent from './LandingPage.html?raw';
import { isUpdateAvailable, onUpdateAvailable, applyPendingUpdate } from '../lib/pwaUpdate';
import { captureReferralCode } from '../lib/referralCode';

/**
 * Where a landing page link goes (seen-referral-program-fix-unify-task.md):
 * only this site ("//x" and "/\x" resolve to another one); a register link
 * carries the kept referral code; a target="_parent" link (the static blog,
 * the register buttons) is a real page load, as before, and the rest go
 * through the app's router.
 */
export function resolveLandingNavigation(raw: string, hard: boolean, origin: string, ref: string | null): { kind: 'none' | 'router' | 'page'; path: string } {
  let url: URL;
  try { url = new URL(raw, origin); } catch { return { kind: 'none', path: '' }; }
  if (url.origin !== origin) return { kind: 'none', path: '' };
  if (ref && url.searchParams.get('view') === 'register' && !url.searchParams.has('ref')) url.searchParams.set('ref', ref);
  return { kind: hard ? 'page' : 'router', path: url.pathname + url.search + url.hash };
}

export default function LandingPage() {
  const navigate = useNavigate();
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // App.tsx only ever mounts this component for an unauthenticated visitor
  // (the "/" route's else-branch) -- there's no cashier session or in-progress
  // sale here to protect, so unlike the rest of the app it's safe to apply a
  // pending update immediately instead of waiting for a banner click.
  useEffect(() => {
    if (isUpdateAvailable()) {
      applyPendingUpdate();
      return;
    }
    return onUpdateAvailable(() => applyPendingUpdate());
  }, []);
  // 100vh is only the fallback before the iframe's first real RESIZE report
  // (landing-bridge.js) arrives -- keeping a fixed height afterward is what
  // caused the nested-scroll mobile/tablet sizing bug (see landing-bridge.js
  // for the full explanation).
  const [iframeHeight, setIframeHeight] = useState<number | null>(null);

  // Keep ?ref= the moment the page opens (lib/referralCode.ts).
  useEffect(() => { captureReferralCode(); }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // SECURITY: only accept messages from this exact iframe (srcDoc
      // content shares the parent's origin, so an origin check alone
      // wouldn't exclude other same-origin windows/iframes — pin to the
      // specific source window too) and only ever to a relative in-app path
      // (for NAVIGATE) or a plain number (for RESIZE).
      if (event.origin !== window.location.origin) return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (event.data?.type === 'NAVIGATE' && typeof event.data.path === 'string' && event.data.path.startsWith('/')) {
        // seen-fields-categories-referral-task.md #5 -- carry the referral
        // code onto the "ابدأ الآن" register link, so Login.tsx can record it.
        // The iframe is srcDoc (no real location/query of its own), so this
        // happens here on the parent side. The code is also kept in this
        // browser (lib/referralCode.ts), which is what survives a visitor who
        // browses first (seen-referral-program-fix-unify-task.md).
        const go = resolveLandingNavigation(event.data.path, event.data.hard === true, window.location.origin, captureReferralCode());
        if (go.kind === 'page') window.location.assign(go.path);
        else if (go.kind === 'router') navigate(go.path);
      } else if (event.data?.type === 'RESIZE' && typeof event.data.height === 'number' && event.data.height > 0) {
        setIframeHeight(event.data.height);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [navigate]);

  // External file, not an inline block: srcDoc iframes inherit the parent
  // document's CSP, and script-src has no 'unsafe-inline' (server.ts) --
  // an inline <script> here would be silently blocked on every real
  // deployment, same issue fixed for LandingPage.html's own inline script.
  const modifiedHtml = htmlContent.replace(
    '</body>',
    `<script src="assets/landing-bridge.js"></script></body>`
  );

  return (
    <iframe
      ref={iframeRef}
      srcDoc={modifiedHtml}
      style={{ width: '100%', height: iframeHeight ? `${iframeHeight}px` : '100vh', border: 'none', display: 'block' }}
      title="Landing Page"
    />
  );
}
