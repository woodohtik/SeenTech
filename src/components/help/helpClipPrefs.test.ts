// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFS, prefsKey, readPrefs, writePrefs } from './helpClipPrefs';

// seen-help-clips-task.md, phase 3: «helpClipPrefs.test.ts: localStorage يرمي خطأ، والنظام يكمل عادي».
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

describe('the help clips\' own settings, per person', () => {
  it('one key per person: seen.helpClips.<userId>', () => {
    expect(prefsKey('u1')).toBe('seen.helpClips.u1');
    expect(prefsKey(null)).toBe('seen.helpClips.anon');
  });

  it('nothing saved: on, nothing watched, nothing turned off', () => {
    expect(readPrefs('u1')).toEqual({ enabled: true, plays: {}, off: {} });
    expect(DEFAULT_PREFS).toEqual({ enabled: true, plays: {}, off: {} });
  });

  it('what is written is read back, and one person\'s is not another\'s', () => {
    writePrefs('u1', { enabled: false, plays: { orders: 2 }, off: { cash: true } });
    expect(readPrefs('u1')).toEqual({ enabled: false, plays: { orders: 2 }, off: { cash: true } });
    expect(readPrefs('u2')).toEqual(DEFAULT_PREFS);
  });

  it('a broken or foreign value reads as the defaults', () => {
    localStorage.setItem('seen.helpClips.u1', '{not json');
    expect(readPrefs('u1')).toEqual(DEFAULT_PREFS);
    localStorage.setItem('seen.helpClips.u1', JSON.stringify({ enabled: 'yes', plays: { orders: 'x', cash: 1 }, off: { orders: 1, cash: true } }));
    expect(readPrefs('u1')).toEqual({ enabled: true, plays: { cash: 1 }, off: { cash: true } });
  });

  it('localStorage throws (private mode, full, blocked): reading gives the defaults, writing does not throw', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    expect(readPrefs('u1')).toEqual(DEFAULT_PREFS);
    expect(() => writePrefs('u1', { enabled: false, plays: {}, off: {} })).not.toThrow();
  });
});
