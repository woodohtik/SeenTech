import { describe, expect, test, vi } from 'vitest';
import { newAddressOf, oldAddressRedirect, readOldAddresses } from './oldAddresses';

// seen-english-urls-task.md, phase 2: the local server answers an old Arabic address with 301 to
// the English one, in one step. (On Vercel the same table is vercel.json's redirects:
// scripts/site/redirects.test.ts.)
const TABLE = { '/الأسعار': '/pricing', '/blog/2-سانتي-وين-تضيع-في-الثوب': '/blog/thobe-length-2cm-loss' };

describe('newAddressOf', () => {
  test('an old address as text, encoded in either case, and with a slash at its end', () => {
    const encoded = encodeURI('/الأسعار');
    for (const address of ['/الأسعار', encoded, encoded.toLowerCase(), '/الأسعار/', `${encoded}/`, `${encoded}//`]) {
      expect(newAddressOf(TABLE, address), address).toBe('/pricing');
    }
    expect(newAddressOf(TABLE, encodeURI('/blog/2-سانتي-وين-تضيع-في-الثوب'))).toBe('/blog/thobe-length-2cm-loss');
  });

  test('a decomposed hamza is the same letter', () => {
    expect(newAddressOf(TABLE, encodeURI('/الأسعار'.normalize('NFD')))).toBe('/pricing');
  });

  test('anything else is not an old address', () => {
    for (const address of ['/', '/pricing', '/blog/thobe-length-2cm-loss', '/الأسعار/x', '/blog/الأسعار', '/login', '/constructor', '/__proto__', '/%E0%A4%A', '/%zz']) {
      expect(newAddressOf(TABLE, address), address).toBeNull();
    }
  });
});

describe('oldAddressRedirect', () => {
  const ask = (path: string, originalUrl = path) => {
    const res = { redirect: vi.fn() };
    const next = vi.fn();
    oldAddressRedirect(TABLE)({ path, originalUrl }, res, next);
    return { res, next };
  };

  test('301 to the new address, once', () => {
    const { res, next } = ask(encodeURI('/الأسعار'));
    expect(res.redirect).toHaveBeenCalledWith(301, '/pricing');
    expect(next).not.toHaveBeenCalled();
  });

  test('what comes after "?" is kept', () => {
    const path = encodeURI('/blog/2-سانتي-وين-تضيع-في-الثوب/');
    const { res } = ask(path, `${path}?utm_source=haraj&x=1`);
    expect(res.redirect).toHaveBeenCalledWith(301, '/blog/thobe-length-2cm-loss?utm_source=haraj&x=1');
  });

  test('an address of today goes on to the files', () => {
    const { res, next } = ask('/pricing');
    expect(res.redirect).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
  });
});

test('a build with no table (a test\'s empty folder) has no old addresses', () => {
  expect(readOldAddresses('no-such-folder/redirects.json')).toEqual({});
});
