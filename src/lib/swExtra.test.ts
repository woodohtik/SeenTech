// @vitest-environment node
/**
 * public/sw-extra.js runs inside the app's service worker. After the rescue
 * release (22 Nov - 3 Dec 2026) a new worker must wait until the app finds
 * the screen safe (updateManager.ts posts SKIP_WAITING); it must never take
 * over or reload open windows by itself.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

type Listener = (event: { waitUntil: (p: Promise<unknown>) => void }) => void;

function loadWorker() {
  const listeners: Record<string, Listener[]> = {};
  const skipWaiting = vi.fn();
  const claim = vi.fn(async () => undefined);
  const matchAll = vi.fn(async () => []);
  const deleted: string[] = [];
  const opened: string[] = [];
  const self = {
    addEventListener: (type: string, fn: Listener) => { (listeners[type] ||= []).push(fn); },
    skipWaiting,
    registration: { active: {} },
    clients: { claim, matchAll },
  };
  const caches = {
    delete: async (name: string) => { deleted.push(name); return true; },
    open: async (name: string) => { opened.push(name); return { match: async () => undefined, put: async () => undefined }; },
  };
  const source = readFileSync(path.resolve(__dirname, '../../public/sw-extra.js'), 'utf8');
  vm.runInNewContext(source, { self, caches, Response, console });
  const fire = async (type: string) => {
    const waits: Promise<unknown>[] = [];
    for (const fn of listeners[type] || []) fn({ waitUntil: (p) => { waits.push(p); } });
    await Promise.all(waits);
    await new Promise((r) => setTimeout(r, 0));
  };
  return { fire, skipWaiting, claim, matchAll, deleted, opened };
}

describe('public/sw-extra.js', () => {
  it('a new worker waits for the app instead of taking over by itself', async () => {
    const w = loadWorker();
    await w.fire('install');
    await w.fire('activate');
    expect(w.skipWaiting).not.toHaveBeenCalled();
    expect(w.claim).not.toHaveBeenCalled();
  });

  it('never reloads open windows on activation', async () => {
    const w = loadWorker();
    await w.fire('activate');
    expect(w.matchAll).not.toHaveBeenCalled();
    expect(w.opened).not.toContain('seen-rescue');
  });

  it('still drops the old on-demand code cache and the rescue mark', async () => {
    const w = loadWorker();
    await w.fire('activate');
    expect(w.deleted).toContain('seen-on-demand-chunks');
    expect(w.deleted).toContain('seen-rescue');
  });
});
