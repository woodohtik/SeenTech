/**
 * Records one customer video of the real Seen screens, the v2 way (seen-customer-videos-fix-task.md, ف1, from
 * docs/tasks/reference/seen-customer-videos/v2/record.js):
 *   npx tsx scripts/videos/record.ts <no> <desktop|mobile> <outDir>
 *   env: SEEN_URL (local only), VIDEO_DEMO (JSON from seed.ts)
 * Writes <outDir>/frames/*.jpg (the page only, at its device scale: no pointer, no zoom) and
 * <outDir>/timeline.json: each frame with its time and where the step's element was, the pointer's moves,
 * the presses, the spotlights and the captions with their times. compose.ts draws the pointer and the
 * spotlights from it at a steady 30 fps, so they move smoothly whatever rate the page was captured at.
 * The rules of time (timing.ts) are kept here, by the recorder itself, not by each scenario.
 *
 * The lessons of the first round, kept:
 *  - no Page.startScreencast (it drops the device scale): CDP's Page.captureScreenshot in a loop, at the
 *    page's own pixel ratio (a plain capture is at 1x: a soft picture);
 *  - no Emulation.* from a second CDP session (it breaks the mouse); the mouse is page.mouse;
 *  - an element's place from getBoundingClientRect, once the scroll has stopped (two equal readings).
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type CDPSession, type Locator, type Page } from '@playwright/test';
import { assertLocalUrl } from './local';
import { scenarioByNo, type Helpers, type Scenario, type VideoDemo } from './scenarios';
import { MOVE_MS, easeInOut, holdFor, spotRect, typeDelay, type Move, type Rect, type View } from './timing';

export type Mode = 'desktop' | 'mobile';
export const VIEW: Record<Mode, View> = {
  // 1920 x 960 sharp, the screen of the 16:9 video above its 120 px band.
  desktop: { width: 1280, height: 640, dsf: 1.5 },
  mobile: { width: 384, height: 624, dsf: 2.5 },
};

export interface Frame { f: string; t: number; target: Rect | null }
export interface Click { t: number; x: number; y: number }
export interface Spot { box: Rect; rect: Rect; start: number; end: number }
export interface Caption { i: number; text: string; start: number; end: number }
export interface Timeline {
  no: number; mode: Mode; view: View; duration: number;
  frames: Frame[]; cursor0: { x: number; y: number }; moves: Move[]; clicks: Click[]; spots: Spot[]; caps: Caption[];
  errors: string[]; blocked: string[];
}

/** The consent already given, the tour and the help clips out of the way; the caret in Seen's colour. */
function initScript() {
  try {
    localStorage.setItem('seen_consent', JSON.stringify({ version: '2026-12-07', at: new Date().toISOString(), choice: { analytics: false, marketing: false } }));
    localStorage.setItem('hasSeenOnboarding', 'true');
    // The help clips (seen-help-clips-task.md) would open over the sections the pointer rests on.
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key: string) {
      return typeof key === 'string' && key.startsWith('seen.helpClips.') ? '{"enabled":false,"plays":{},"off":{}}' : get.call(this, key);
    };
  } catch { /* storage closed */ }
  addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style'); s.textContent = '*{caret-color:#0f6e96}'; document.head.appendChild(s);
  });
}

/** Not filmed: into the app as the demo shop's owner (as e2e/golden/helpers.ts signInAs). */
async function signInOwner(page: Page, demo: VideoDemo) {
  await page.goto('/login');
  await page.getByPlaceholder('example@mail.com أو 05xxxxxxxx').fill(demo.ownerEmail);
  await page.getByPlaceholder('••••••••').first().fill(demo.ownerPassword);
  await page.getByRole('button', { name: 'تسجيل الدخول' }).first().click();
  const moveHere = page.getByRole('button', { name: 'نعم، الدخول في هذا الجهاز' });
  const deadline = Date.now() + 30_000;
  while (/\/login/.test(new URL(page.url()).pathname) && !(await moveHere.isVisible().catch(() => false))) {
    if (Date.now() > deadline) throw new Error('the owner did not get past the sign-in page');
    await page.waitForTimeout(250);
  }
  if (await moveHere.isVisible().catch(() => false)) await moveHere.click();
  await page.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 30_000 });
  const skip = page.getByRole('button', { name: 'تخطي' });
  if (await skip.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) await skip.click();
}

/** Not filmed: video 2 starts where video 1 ends, so the new person signs up first. */
async function signUpNew(page: Page, demo: VideoDemo) {
  await page.goto('/login?view=register');
  await page.getByLabel(/^الاسم الكامل/).fill(demo.newName);
  await page.getByLabel(/^رقم الجوال/).fill(demo.newPhone);
  await page.getByLabel(/^البريد الإلكتروني/).fill(demo.newEmail);
  await page.getByLabel(/^كلمة المرور/).first().fill(demo.newPassword);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'إنشاء حساب', exact: true }).click();
  await page.locator('#onboarding-shopName').waitFor({ timeout: 40_000 });
}

const rectOf = (loc: Locator): Promise<Rect> => loc.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const same = (a: Rect, b: Rect) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1;

export async function recordVideo(sc: Scenario, mode: Mode, out: string, opts: {
  baseUrl: string; demo: VideoDemo; log?: (s: string) => void;
  /** Called once a step's element is lit (the help clips read the size of its words here: clips.ts). */
  onCap?: (i: number, target: Locator) => Promise<void>;
}): Promise<Timeline> {
  const base = assertLocalUrl(opts.baseUrl, 'SEEN_URL');
  const view = VIEW[mode];
  const framesDir = path.join(out, 'frames');
  fs.rmSync(framesDir, { recursive: true, force: true });
  fs.mkdirSync(framesDir, { recursive: true });
  const browser = await chromium.launch();
  const errors: string[] = [];
  try {
    const ctx = await browser.newContext({
      viewport: { width: view.width, height: view.height }, deviceScaleFactor: view.dsf,
      locale: 'ar-SA', timezoneId: 'Asia/Riyadh', hasTouch: false, baseURL: base,
    });
    // Nothing leaves this machine: a request to any host but the local ones is refused, except
    // the map's public tiles (video 2's map, OnboardingMap.tsx), which carry nothing of the shop.
    const blocked = new Set<string>();
    await ctx.route((url) => /^https?:$/.test(url.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(url.hostname) && !/\.tile\.openstreetmap\.org$/.test(url.hostname),
      (r) => { blocked.add(new URL(r.request().url()).hostname); return r.abort('blockedbyclient'); });
    await ctx.addInitScript(initScript);
    // A request this recorder refused is its own doing, not the page's error.
    // And one line is this build's own: it is made with no Firebase keys on purpose (nothing of this
    // machine's env reaches it); the shops' app has them. Every other console error counts.
    const ownDoing = /ERR_BLOCKED_BY_CLIENT|^\[CRITICAL\] Firebase Auth failed to initialize\. Check environment variables\.$/;
    const watch = (p: Page) => {
      p.setDefaultTimeout(20_000);
      p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      p.on('console', (m) => { if (m.type() === 'error' && !ownDoing.test(m.text())) errors.push(`console.error: ${m.text()}${m.location().url ? ` (${m.location().url.replace(/[?#].*$/, '')})` : ''}`); });
    };
    const page = await ctx.newPage();
    watch(page);

    if (sc.who === 'owner') await signInOwner(page, opts.demo);
    else if (sc.who === 'new-after-signup') await signUpNew(page, opts.demo);
    if (sc.start) {
      await page.goto(sc.start, { waitUntil: 'load', timeout: 60_000 });
      // A quiet network if it comes (a live connection can keep it from ever coming).
      await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined);
    }
    await page.waitForTimeout(1500);
    errors.length = 0; // what happened before the recording is not in the video

    // The page on screen, and its CDP session (both through CDP: page.screenshot waits on the page and once stood 20 s still).
    const sessions = new Map<Page, CDPSession>([[page, await ctx.newCDPSession(page)]]);
    let onScreen = page;
    let mx = view.width * 0.5; let my = view.height * 0.6;
    const cursor0 = { x: mx, y: my };
    const frames: Frame[] = []; const moves: Move[] = []; const clicks: Click[] = []; const spots: Spot[] = []; const caps: Caption[] = [];
    let target = null as Locator | null; // the step's element, looked for on each frame
    let spot: Spot | null = null;
    let lastAction: number | null = null;
    let rec = true; const t0 = Date.now();
    const now = () => (Date.now() - t0) / 1000;
    // A page loading has no frame to give for a moment: the last one holds, as a browser shows it. A gap anywhere else is reported.
    const loads: number[] = [];
    page.on('domcontentloaded', () => loads.push(now())); // whole documents only, not the app's own route changes
    const loading = (t: number) => loads.some((at) => t >= at - 3.5 && t <= at + 4);
    const gaps: Array<{ t: number; why: string }> = []; // judged at the end, when every load is known

    const grab = async (): Promise<Buffer> => {
      const cdp = sessions.get(onScreen)!;
      const { cssVisualViewport: vv } = await cdp.send('Page.getLayoutMetrics');
      const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92, optimizeForSpeed: true, clip: { x: vv.pageX, y: vv.pageY, width: view.width, height: view.height, scale: view.dsf } });
      return Buffer.from(shot.data, 'base64');
    };
    const loop = (async () => {
      while (rec) {
        const t = now();
        // One grab at a time (several waiting at once slow the page itself). A slow or failed one is a gap,
        // reported unless a page was loading; 8 s is only the stop for one that never answers.
        let timer: ReturnType<typeof setTimeout> | undefined;
        const data = await Promise.race([grab(), new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('no frame within 8 s')), 8_000); })])
          .catch((e: Error) => { gaps.push({ t, why: e.message.split('\n')[0] }); return null; })
          .finally(() => clearTimeout(timer));
        if (now() - t > 1.2) gaps.push({ t, why: `a frame took ${(now() - t).toFixed(1)} s` });
        if (!data) continue;
        const f = path.join(framesDir, `f${String(frames.length).padStart(5, '0')}.jpg`);
        fs.writeFileSync(f, data);
        const box = target ? await target.boundingBox({ timeout: 250 }).catch(() => null) : null;
        frames.push({ f, t, target: box && { x: box.x, y: box.y, w: box.width, h: box.height } });
      }
    })();

    // A hold counts from the first frame of a page just loaded: else it runs out while no frame is taken.
    const pause = async (ms: number) => {
      const last = loads[loads.length - 1];
      for (let i = 0; last !== undefined && i < 50 && !frames.some((f) => f.t > last + 0.3); i++) await onScreen.waitForTimeout(100);
      await onScreen.waitForTimeout(ms);
    };
    const spotOff = () => { if (spot) { spot.end = now(); spot = null; } };
    const spotOn = (box: Rect) => {
      if (spot && same(spot.box, box)) return;
      spotOff();
      spot = { box, rect: spotRect(box, view), start: now(), end: Number.POSITIVE_INFINITY };
      spots.push(spot);
    };
    /** Into full view if it is not (a scroll turns the spotlight off first), then its box once still. */
    const settle = async (loc: Locator): Promise<Rect> => {
      // A limit, not the page's none: a target that never shows fails with its name instead of holding the run.
      await loc.waitFor({ state: 'visible', timeout: 20_000 });
      // In view = what is on top at its middle is it (not a sticky bar or a sheet over it).
      const inView = await loc.evaluate((el) => {
        const r = el.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2;
        if (r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth) return r.height > window.innerHeight && r.top <= 0;
        const top = document.elementFromPoint(x, y); return !!top && (top === el || el.contains(top) || top.contains(el));
      });
      if (!inView) { spotOff(); await loc.evaluate((el) => el.scrollIntoView({ behavior: 'smooth', block: 'center' })); await pause(450); }
      let b = await rectOf(loc);
      for (let i = 0; i < 20; i++) { await pause(80); const c = await rectOf(loc); const still = same(c, b); b = c; if (still) break; }
      return b;
    };
    const moveTo = async (loc: Locator, b: Rect) => {
      const x = b.x + b.w * (mode === 'mobile' ? 0.5 : 0.6); const y = b.y + b.h * 0.55;
      // By the clock, not by a count of steps: each step waits on the page, and 36 of them once took 1.7 s.
      const sx = mx; const sy = my; const start = now();
      for (let u = 0; u < 1;) {
        await loc.page().waitForTimeout(16);
        u = Math.min(((now() - start) * 1000) / MOVE_MS, 1);
        const k = easeInOut(u); mx = sx + (x - sx) * k; my = sy + (y - sy) * k;
        await loc.page().mouse.move(mx, my);
      }
      moves.push({ t0: start, t1: now(), x0: sx, y0: sy, x1: mx, y1: my });
    };
    /** The pointer goes, then the spotlight comes, then the press. */
    const press = async (loc: Locator, o?: { dispatch?: boolean }) => {
      const b = await settle(loc);
      if (spot && !same(spot.box, b)) spotOff();
      await moveTo(loc, b);
      spotOn(b);
      await pause(350);
      clicks.push({ t: now(), x: mx, y: my });
      if (o?.dispatch) await loc.dispatchEvent('click');
      else {
        // Never a press on something else (a «واتساب» next to it): what is under the pointer must be the target.
        const hit = await loc.evaluate((el, [x, y]) => { const top = document.elementFromPoint(x, y); return !!top && (top === el || el.contains(top) || top.contains(el)); }, [mx, my] as const);
        if (!hit) throw new Error(`the pointer is not over its target (${String(loc)}): not pressed`);
        await loc.page().mouse.down(); await pause(90); await loc.page().mouse.up();
      }
      lastAction = now();
    };
    const tap: Helpers['tap'] = async (loc, o) => {
      await press(loc, o);
      await pause(400);
      spotOff(); // what the press opens is not left in the dark
      lastAction = now();
    };
    /** The step before holds its time (timing.ts) before anything of the next one shows. */
    const restOf = (last: boolean) => { const c = caps[caps.length - 1]; return c ? holdFor({ now: now(), stepStart: c.start, lastAction, last }) : 0; };
    const hold = async (last: boolean) => { await pause(restOf(last) * 1000); };
    const cap: Helpers['cap'] = async (i, loc) => {
      await hold(false);
      await loc.waitFor({ state: 'visible', timeout: 30_000 });
      if (loc.page() !== onScreen) { // a tab opened beside the app comes on screen, or the app comes back
        if (!sessions.has(loc.page())) sessions.set(loc.page(), await ctx.newCDPSession(loc.page()));
        spotOff(); onScreen = loc.page(); await loc.page().bringToFront();
      }
      const b = await settle(loc);
      const t = now();
      if (caps.length) caps[caps.length - 1].end = t;
      caps.push({ i, text: sc.caps[i], start: t, end: t });
      target = loc;
      spotOn(b);
      await opts.onCap?.(i, loc);
    };
    const h: Helpers = {
      page, mobile: mode === 'mobile', demo: opts.demo, cap, pause, tap,
      typeIn: async (loc, text) => {
        await press(loc);
        await pause(250);
        await loc.page().keyboard.press('ControlOrMeta+A');
        await loc.page().keyboard.type(text, { delay: typeDelay(text) });
        lastAction = now();
        await pause(400);
      },
      scrollTo: async (loc) => { const b = await settle(loc); await moveTo(loc, b); await pause(300); },
      // What the step brought is now what it shows: the check at its middle looks for it.
      spot: async (loc) => { spotOn(await settle(loc)); target = loc; },
      orderTab: async (form, name) => {
        const tabs = form.locator('[data-order-tabs]');
        if (await tabs.isVisible().catch(() => false)) await tap(tabs.locator(`[data-tab="${name}"]`));
      },
      tapIfShown: async (loc, ms = 4_000) => {
        if (!(await loc.waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false))) return false;
        await tap(loc); return true;
      },
      openTab: async (url) => {
        const tab = await ctx.newPage(); watch(tab);
        await tab.goto(url, { waitUntil: 'load', timeout: 60_000 });
        await page.bringToFront(); // out of sight until a step's element is on it
        return tab;
      },
    };

    await page.mouse.move(mx, my);
    await pause(800);
    try {
      await sc.run(h);
      // The last step holds 2.5 s after its last action; its last second a clear screen, without the spotlight.
      await pause(Math.max(restOf(true) - 1, 0) * 1000);
      spotOff(); await pause(1000);
    } catch (e) {
      rec = false; await loop;
      const shot = path.join(out, 'failed.png');
      await onScreen.screenshot({ path: shot }).catch(() => undefined);
      const at = caps.length ? `at caption ${caps[caps.length - 1].i + 1} «${caps[caps.length - 1].text}»` : 'before the first caption';
      const said = errors.length ? ` -- the page said: ${errors.slice(-3).join(' | ')}` : '';
      throw new Error(`video ${sc.no} (${mode}) stopped ${at}: ${(e as Error).message.split('\n')[0]} -- the page as it was: ${shot}${said}`);
    }
    const end = now();
    if (caps.length) caps[caps.length - 1].end = end;
    for (const s of spots) if (!Number.isFinite(s.end)) s.end = end;
    rec = false; await loop;
    for (const g of gaps) if (!loading(g.t)) errors.push(`a frame was not taken at ${g.t.toFixed(1)} s: ${g.why}`);
    const timeline: Timeline = { no: sc.no, mode, view, duration: now(), frames, cursor0, moves, clicks, spots, caps, errors, blocked: [...blocked].sort() };
    fs.writeFileSync(path.join(out, 'timeline.json'), JSON.stringify(timeline, null, 1));
    opts.log?.(`video ${sc.no} ${mode}: ${frames.length} frames in ${timeline.duration.toFixed(1)} s (${(frames.length / timeline.duration).toFixed(1)} a second)`);
    return timeline;
  } finally {
    await browser.close();
  }
}

// The CLI: npx tsx scripts/videos/record.ts <no> <desktop|mobile> <outDir>
const invoked = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (invoked) {
  const [no, mode, out] = process.argv.slice(2);
  if (!no || (mode !== 'desktop' && mode !== 'mobile') || !out) { console.error('usage: record.ts <no> <desktop|mobile> <outDir>'); process.exit(2); }
  recordVideo(scenarioByNo(Number(no)), mode, out, { baseUrl: process.env.SEEN_URL || 'http://localhost:3000', demo: JSON.parse(process.env.VIDEO_DEMO || '{}'), log: console.log })
    .catch((e) => { console.error((e as Error).message); process.exit(1); });
}
