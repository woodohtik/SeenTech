/**
 * Records one customer video of the real Seen screens (seen-customer-videos-task.md, phase 1),
 * from docs/tasks/reference/seen-customer-videos/record.js:
 *   npx tsx scripts/videos/record.ts <no> <desktop|mobile> <outDir>
 *   env: SEEN_URL (local only), VIDEO_DEMO (JSON from seed.ts)
 * Writes <outDir>/frames/*.jpg and <outDir>/timeline.json: each frame with its time and the
 * pointer, each caption with its start and end, and every page error seen while recording.
 *
 * The lessons of the example, kept:
 *  - no Page.startScreencast (it drops the device scale); a screenshot loop instead:
 *    the phone (dsf 2.5) through Playwright's own page.screenshot, the desktop through CDP;
 *  - no Emulation.* from a second CDP session (it breaks the mouse); the mouse is page.mouse;
 *  - an element's place from getBoundingClientRect, once the scroll has stopped (two equal readings).
 * New: the desktop's gentle zoom (1.3x, following the pointer) is captured, not resized
 * afterwards: Page.captureScreenshot's clip with a scale renders the region sharp.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Locator, type Page } from '@playwright/test';
import { assertLocalUrl } from './local';
import { scenarioByNo, type Helpers, type Scenario, type VideoDemo } from './scenarios';

export type Mode = 'desktop' | 'mobile';
export const VIEW = {
  desktop: { width: 1600, height: 900, dsf: 1 },
  mobile: { width: 384, height: 624, dsf: 2.5 },
} as const;
/** The desktop frame as the finished video places it (1440 x 810, compose.ts). */
const DESKTOP_OUT_W = 1440;
const ZOOM_MAX = 1.3;
/** Seconds: the zoom comes in after the first, and goes out over the last. */
const ZOOM_IN_AT = 1.0;
const ZOOM_EASE = 1.4;
const ZOOM_OUT_HOLD = 2.2;

export interface Frame { f: string; t: number; x: number; y: number }
export interface Caption { i: number; text: string; start: number; end: number }
export interface Timeline { frames: Frame[]; caps: Caption[]; duration: number; errors: string[]; blocked: string[]; mode: Mode; no: number }

const ease = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, u)));

/** The drawn pointer (a dot for the phone), the consent already given, the tour and the help clips out of the way. */
function initScript({ touch }: { touch: boolean }) {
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
    const s = document.createElement('style');
    s.textContent = `#__cur{position:fixed;z-index:2147483647;pointer-events:none;left:-50px;top:-50px;transition:none}
      #__cur.touch{width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(15,110,150,.28);border:2px solid rgba(15,110,150,.8)}
      #__cur .r{position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;border:3px solid #0f6e96;opacity:0}
      #__cur.touch .r{left:0;top:0;width:30px;height:30px}
      #__cur.down .r{animation:__r .5s ease-out}
      @keyframes __r{from{opacity:.9;transform:scale(.3)}to{opacity:0;transform:scale(2)}}
      *{caret-color:#0f6e96}`;
    document.head.appendChild(s);
    const c = document.createElement('div'); c.id = '__cur'; if (touch) c.className = 'touch';
    c.innerHTML = touch ? '<span class="r"></span>' : '<svg width="22" height="28" viewBox="0 0 16 20"><path d="M1 1l13 9-6 1 3.5 7-2.6 1.2L5.5 12 1 16z" fill="#0e2a42" stroke="#fff" stroke-width="1.3"/></svg><span class="r"></span>';
    document.body.appendChild(c);
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => { c.classList.remove('down'); void c.offsetWidth; c.classList.add('down'); }, true);
    (window as unknown as { __ring: () => void }).__ring = () => { c.classList.remove('down'); void c.offsetWidth; c.classList.add('down'); };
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

export async function recordVideo(sc: Scenario, mode: Mode, out: string, opts: { baseUrl: string; demo: VideoDemo; log?: (s: string) => void }): Promise<Timeline> {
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
    await ctx.addInitScript(initScript, { touch: mode === 'mobile' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20_000);
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    // A request this recorder refused is its own doing, not the page's error.
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_BLOCKED_BY_CLIENT/.test(m.text())) errors.push(`console.error: ${m.text()}`); });

    if (sc.who === 'owner') await signInOwner(page, opts.demo);
    else if (sc.who === 'new-after-signup') await signUpNew(page, opts.demo);
    if (sc.start) {
      await page.goto(sc.start, { waitUntil: 'load', timeout: 60_000 });
      // A quiet network if it comes (a live connection can keep it from ever coming).
      await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined);
    }
    await page.waitForTimeout(1500);
    errors.length = 0; // what happened before the recording is not in the video

    const cdp = mode === 'desktop' ? await ctx.newCDPSession(page) : null;
    let mx = view.width * 0.5; let my = view.height * 0.8;
    let cx = mx; let cy = my; let prevT: number | null = null;
    let endAt: number | null = null; // when the steps finished: the zoom goes out from here
    const frames: Frame[] = []; let rec = true; const t0 = Date.now();
    const now = () => (Date.now() - t0) / 1000;

    const grab = async (t: number): Promise<Buffer> => {
      if (!cdp) return page.screenshot({ type: 'jpeg', quality: 92, caret: 'initial' });
      const zin = ease((t - ZOOM_IN_AT) / ZOOM_EASE);
      const zout = endAt === null ? 0 : ease((t - endAt) / ZOOM_EASE);
      const z = 1 + (ZOOM_MAX - 1) * zin * (1 - zout);
      const a = prevT === null ? 1 : 1 - Math.exp(-(t - prevT) / 0.7); prevT = t;
      cx += (mx - cx) * a; cy += (my - cy) * a;
      const w = view.width / z; const h = view.height / z;
      const left = Math.min(Math.max(cx - w / 2, 0), view.width - w);
      const top = Math.min(Math.max(cy - h / 2, 0), view.height - h);
      const { cssVisualViewport: vv } = await cdp.send('Page.getLayoutMetrics');
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'jpeg', quality: 92, optimizeForSpeed: true,
        clip: { x: vv.pageX + left, y: vv.pageY + top, width: w, height: h, scale: DESKTOP_OUT_W / w },
      });
      return Buffer.from(shot.data, 'base64');
    };
    const loop = (async () => {
      while (rec) {
        const t = now();
        const data = await grab(t);
        const f = path.join(framesDir, `f${String(frames.length).padStart(5, '0')}.jpg`);
        fs.writeFileSync(f, data);
        frames.push({ f, t, x: mx, y: my });
      }
    })();

    const caps: Caption[] = [];
    const cap = (i: number) => {
      const t = now();
      if (caps.length) caps[caps.length - 1].end = t;
      caps.push({ i, text: sc.caps[i], start: t, end: t });
    };
    const pause = (ms: number) => page.waitForTimeout(ms);
    const box = (loc: Locator) => loc.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    const goTo = async (loc: Locator) => {
      await loc.waitFor({ state: 'visible' });
      await loc.evaluate((el) => el.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      await pause(450);
      let b = await box(loc);
      for (let i = 0; i < 20; i++) { await pause(80); const c = await box(loc); const still = Math.abs(c.y - b.y) < 0.5 && Math.abs(c.x - b.x) < 0.5; b = c; if (still) break; }
      const x = b.x + b.width * (mode === 'mobile' ? 0.5 : 0.6); const y = b.y + b.height / 2;
      const steps = 28; const sx = mx; const sy = my;
      for (let i = 1; i <= steps; i++) { const k = 1 - Math.pow(1 - i / steps, 3); mx = sx + (x - sx) * k; my = sy + (y - sy) * k; await page.mouse.move(mx, my); await pause(14); }
    };
    const tap: Helpers['tap'] = async (loc, o) => {
      await goTo(loc); await pause(180);
      if (o?.dispatch) { await page.evaluate(() => (window as unknown as { __ring?: () => void }).__ring?.()); await loc.dispatchEvent('click'); }
      else { await page.mouse.down(); await pause(90); await page.mouse.up(); }
      await pause(350);
    };
    const h: Helpers = {
      page, mobile: mode === 'mobile', demo: opts.demo, cap, pause, tap,
      typeIn: async (loc, text, delay = 75) => { await tap(loc); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(text, { delay }); await pause(500); },
      scrollTo: async (loc) => { await goTo(loc); await pause(400); },
      orderTab: async (form, name) => {
        const tabs = form.locator('[data-order-tabs]');
        if (await tabs.isVisible().catch(() => false)) await tap(tabs.locator(`[data-tab="${name}"]`));
      },
      tapIfShown: async (loc, ms = 4_000) => {
        if (!(await loc.waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false))) return false;
        await tap(loc); return true;
      },
    };

    await page.mouse.move(mx, my);
    await pause(1000);
    try {
      await sc.run(h);
    } catch (e) {
      rec = false; await loop;
      const shot = path.join(out, 'failed.png');
      await page.screenshot({ path: shot }).catch(() => undefined);
      const at = caps.length ? `at caption ${caps[caps.length - 1].i + 1} «${caps[caps.length - 1].text}»` : 'before the first caption';
      throw new Error(`video ${sc.no} (${mode}) stopped ${at}: ${(e as Error).message.split('\n')[0]} -- the page as it was: ${shot}`);
    }
    if (caps.length) caps[caps.length - 1].end = now();
    if (mode === 'desktop') { endAt = now(); await pause(ZOOM_OUT_HOLD * 1000); }
    rec = false; await loop;
    const timeline: Timeline = { frames, caps, duration: now(), errors, blocked: [...blocked].sort(), mode, no: sc.no };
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
