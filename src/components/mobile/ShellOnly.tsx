import type React from 'react';
import { usePhoneShell } from '../../lib/usePhoneShell';

/*
 * seen-mobile-first-task.md: the phone's pieces and the desktop's, one side on the page at a time. Their CSS
 * (lg:hidden, max-lg:hidden) stays, for the first paint; these take the other side's copy out of the page,
 * so its names, words and ids are never there twice.
 */

/** Only under 1024px. */
export function PhoneOnly({ children }: { children: React.ReactNode }) {
  return usePhoneShell() === false ? null : <>{children}</>;
}

/** Only from 1024px. */
export function DesktopOnly({ children }: { children: React.ReactNode }) {
  return usePhoneShell() === true ? null : <>{children}</>;
}
