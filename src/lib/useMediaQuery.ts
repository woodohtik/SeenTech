import { useEffect, useState } from 'react';

/**
 * Whether the window matches a media query now, kept as it changes. For the
 * few places where one field has to sit in a different part of the page by
 * the window's size (the new order's delivery date: in the top strip on a
 * computer, in the second tab on a phone) -- a field cannot be drawn twice.
 * Where the browser has no matchMedia (tests): `fallback`.
 */
export function useMediaQuery(query: string, fallback = true): boolean {
  const read = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : fallback);
  const [matches, setMatches] = useState(read);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    onChange();
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}
