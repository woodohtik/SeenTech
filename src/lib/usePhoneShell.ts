import { useEffect, useState } from 'react';
import { SIDEBAR_FROM_PX } from './shellLayout';

/** Under 1024px: the phone's shell (isMobileShell), as Tailwind's `max-lg:` draws it. */
export const PHONE_SHELL_QUERY = `(max-width: ${SIDEBAR_FROM_PX - 0.02}px)`;

/**
 * seen-mobile-first-task.md: whether the window is the phone's shell now, kept as it changes; null where the
 * browser has no matchMedia (the unit tests' jsdom), where both shells stay, as the CSS alone draws them.
 */
export function usePhoneShell(): boolean | null {
  const read = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_SHELL_QUERY).matches : null);
  const [phone, setPhone] = useState(read);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(PHONE_SHELL_QUERY);
    const onChange = () => setPhone(list.matches);
    onChange();
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, []);
  return phone;
}
