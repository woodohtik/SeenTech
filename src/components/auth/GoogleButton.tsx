import React, { useEffect, useRef } from 'react';

type Credential = { credential: string };

// Google Identity Services is set up once per page (seen-splash-pickers-style-
// groups-google-signup-task.md, phase 5): the sign-in and the sign-up buttons
// share it, and its callback forwards to whichever button is showing now.
let initializedFor: string | null = null;
let current: ((response: Credential) => void) | null = null;
const forward = (response: Credential) => current?.(response);

/** For tests: forget the setup above. */
export function resetGoogleButtonForTests() {
  initializedFor = null;
  current = null;
}

/**
 * Google's own button (moved out of Login.tsx as it was). It has to be
 * Google's real button, not a custom-styled trigger -- GIS renders it inside a
 * cross-origin iframe, which can't be clicked programmatically from our own
 * button for security reasons. No client id: nothing.
 */
export function GoogleButton({ clientId, text, locale, onCredential }: {
  clientId: string | undefined;
  /** 'continue_with' to sign in, 'signup_with' to make an account. */
  text: 'continue_with' | 'signup_with';
  /** The screen's language, so the button reads «التسجيل عبر Google» in Arabic. */
  locale: string;
  onCredential: (response: Credential) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    current = onCredential;
    return () => { if (current === onCredential) current = null; };
  }, [onCredential]);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    const renderGoogleButton = () => {
      if (cancelled) return;
      const google = (window as any).google;
      if (!google?.accounts?.id || !ref.current) return;
      if (initializedFor !== clientId) {
        google.accounts.id.initialize({ client_id: clientId, callback: forward });
        initializedFor = clientId;
      }
      ref.current.innerHTML = '';
      google.accounts.id.renderButton(ref.current, {
        theme: 'outline',
        size: 'large',
        width: 336,
        shape: 'pill',
        text,
        locale,
        logo_alignment: 'center',
      });
    };

    if ((window as any).google?.accounts?.id) {
      renderGoogleButton();
      return () => { cancelled = true; };
    }

    const existing = document.getElementById('google-identity-script') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', renderGoogleButton, { once: true });
      return () => { cancelled = true; };
    }

    // seen-performance-first-open-login-task.md Phase 1: fetched once the
    // form is on screen and the browser is idle, so the Google script does
    // not compete with the form's own first paint.
    const loadScript = () => {
      if (cancelled) return;
      const already = document.getElementById('google-identity-script');
      if (already) { already.addEventListener('load', renderGoogleButton, { once: true }); return; }
      const script = document.createElement('script');
      script.id = 'google-identity-script';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.addEventListener('load', renderGoogleButton, { once: true });
      document.body.appendChild(script);
    };
    const idle = (window as any).requestIdleCallback as ((cb: () => void, opts?: { timeout: number }) => number) | undefined;
    const handle = idle ? idle(loadScript, { timeout: 1500 }) : window.setTimeout(loadScript, 300);

    return () => {
      cancelled = true;
      if (idle) (window as any).cancelIdleCallback?.(handle); else window.clearTimeout(handle);
    };
  }, [clientId, text, locale]);

  if (!clientId) return null;
  return <div ref={ref} className="w-full flex justify-center" />;
}

/** «أو» between Google's button and the form's fields, as on the sign-in form. */
export function OrDivider({ label }: { label: string }) {
  return (
    <div className="relative py-4">
      <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border"></div></div>
      <div className="relative flex justify-center text-sm uppercase"><span className="bg-surface-muted px-2 text-content-muted font-bold">{label}</span></div>
    </div>
  );
}
