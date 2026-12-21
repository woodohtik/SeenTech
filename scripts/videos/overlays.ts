/**
 * The still layers of a video, from docs/tasks/reference/seen-customer-videos/v2/overlays.js
 * (seen-customer-videos-fix-task.md, ف1). 16:9: the screen over the whole width and, under it, a 120 px
 * band in Seen's colour (the logo and «سين» on the right, the step's number and words in the middle at
 * 46 px, «N من 8 · العنوان» on the left), one band per step and an empty one. 9:16 as before: the
 * background with the logo and the video's number, the rounded window's mask, each step's caption.
 * Both: the start card and the end card. The words come from scenarios.ts itself.
 * Every text is IBM Plex Sans Arabic SemiBold (the founder's choice, 13 December), inlined
 * as a data URI; the face covers every weight, so the browser never fakes a bolder one.
 * A caption that does not fit its band is reported (scrollHeight > clientHeight).
 *   npx tsx scripts/videos/overlays.ts <no> <outDir>
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { scenarioByNo, type Scenario } from './scenarios';

export const BG = '#0b5374';
export type Kind = 'wide' | 'tall';
export const LAYOUT = {
  wide: { W: 1920, H: 1080, win: { x: 0, y: 0, w: 1920, h: 960, r: 0 }, cap: { y: 960, h: 120, fs: 46 }, logo: 58, chipFs: 26, top: 0 },
  tall: { W: 1080, H: 1920, win: { x: 108, y: 176, w: 864, h: 1404, r: 30 }, cap: { y: 1610, h: 270, fs: 58 }, logo: 74, chipFs: 30, top: 50 },
} as const;

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');
const dataUri = (file: string, type: string) => `data:${type};base64,${fs.readFileSync(path.join(REPO, file)).toString('base64')}`;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The end card: «الفيديو التالي» and its title, or for the last one the series' closing line. */
export function outroWords(sc: Pick<Scenario, 'no' | 'of' | 'next'>): { above: string; big: string } {
  return sc.no === sc.of ? { above: 'شكراً لمتابعتك', big: sc.next } : { above: 'الفيديو التالي', big: sc.next };
}

export async function drawOverlays(sc: Scenario, out: string): Promise<{ overflow: string[] }> {
  fs.mkdirSync(out, { recursive: true });
  const PLEX = dataUri('public/fonts/IBMPlexSansArabic-SemiBold.ttf', 'font/ttf');
  const LOGO = dataUri('public/icon-512.png', 'image/png');
  const css = `@font-face{font-family:T;src:url(${PLEX});font-weight:100 900}
    *{margin:0;box-sizing:border-box;font-synthesis:none}html,body{background:transparent;font-family:T;direction:rtl;color:#fff}`;
  const overflow: string[] = [];
  const browser = await chromium.launch();
  try {
    for (const [name, l] of Object.entries(LAYOUT) as Array<[Kind, (typeof LAYOUT)[Kind]]>) {
      const p = await browser.newPage({ viewport: { width: l.W, height: l.H } });
      const shot = async (html: string, file: string, transparent = true) => {
        await p.setContent(`<style>${css}</style>${html}`);
        await p.evaluate(() => document.fonts.ready);
        await p.waitForTimeout(120);
        await p.screenshot({ path: path.join(out, `${name}-${file}.png`), omitBackground: transparent });
      };
      const head = `<div style="position:absolute;top:${l.top}px;right:${l.win.x}px;display:flex;align-items:center;gap:14px"><img src="${LOGO}" style="height:${l.logo}px;border-radius:14px;background:#fff;padding:6px"><b style="font-size:${l.logo * 0.62}px">سين</b></div>
        <div style="position:absolute;top:${l.top + l.logo / 2 - l.chipFs}px;left:${l.win.x}px;display:flex;align-items:center;gap:10px;background:#ffffff1f;border:1px solid #ffffff33;border-radius:99px;padding:${l.chipFs * 0.35}px ${l.chipFs * 0.8}px;font-size:${l.chipFs}px"><span style="background:#fff;color:${BG};border-radius:99px;padding:2px ${l.chipFs * 0.45}px">${sc.no} من ${sc.of}</span>${esc(sc.title)}</div>`;
      const sky = `background:radial-gradient(120% 80% at 80% 0%,#1487b8 0%,${BG} 55%,#083d56 100%)`;
      if (name === 'wide') {
        // The band: one empty, under everything, and one for each step over it.
        await p.setViewportSize({ width: l.W, height: l.cap.h });
        const chip = `<span style="flex:none;font-size:${l.chipFs}px;background:#ffffff22;border:1px solid #ffffff44;border-radius:99px;padding:${l.chipFs * 0.3}px ${l.chipFs * 0.75}px;white-space:nowrap">${sc.no} من ${sc.of} · ${esc(sc.title)}</span>`;
        const band = (inner: string) => `<div id="band" style="width:${l.W}px;height:${l.cap.h}px;background:linear-gradient(180deg,#0f6e96,${BG});display:flex;align-items:center;padding:0 40px;gap:22px;overflow:hidden">
          <img src="${LOGO}" style="flex:none;height:${l.logo}px;border-radius:14px;background:#fff;padding:5px"><b style="flex:none;font-size:34px">سين</b>
          <div id="mid" style="flex:1;display:flex;align-items:center;justify-content:center;gap:18px;min-width:0">${inner}</div>${chip}</div>`;
        await shot(band(''), 'bar', false);
        for (const [i, c] of sc.caps.entries()) {
          await shot(band(`<span style="flex:none;width:${l.logo}px;height:${l.logo}px;border-radius:99px;background:#fff;color:${BG};display:grid;place-items:center;font-size:${l.logo * 0.58}px">${i + 1}</span>
            <span id="words" style="font-size:${l.cap.fs}px;white-space:nowrap">${esc(c)}</span>`), `cap${i}`, false);
          const fits = await p.evaluate(() => { const m = document.getElementById('mid')!; return m.scrollWidth <= m.clientWidth; });
          if (!fits) overflow.push(`${name} caption ${i + 1} «${c}»`);
        }
      } else {
        await shot(`<div style="position:fixed;inset:0;${sky}"></div>
          <div style="position:absolute;left:${l.win.x}px;top:${l.win.y}px;width:${l.win.w}px;height:${l.win.h}px;border-radius:${l.win.r}px;box-shadow:0 30px 70px #0007,0 0 0 1px #ffffff26"></div>${head}`, 'bg', false);
        await p.setViewportSize({ width: l.win.w, height: l.win.h });
        await shot(`<div style="position:fixed;inset:0;background:#000"><div style="position:absolute;inset:0;background:#fff;border-radius:${l.win.r}px"></div></div>`, 'mask', false);
        await p.setViewportSize({ width: l.W, height: l.cap.h });
        for (const [i, c] of sc.caps.entries()) {
          await shot(`<div id="band" style="height:${l.cap.h}px;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:${l.cap.fs * 0.45}px;padding:0 ${l.win.x}px">
            <span style="flex:none;width:${l.cap.fs * 1.25}px;height:${l.cap.fs * 1.25}px;border-radius:99px;background:#fff;color:${BG};display:grid;place-items:center;font-size:${l.cap.fs * 0.7}px">${i + 1}</span>
            <span style="font-size:${l.cap.fs}px;line-height:1.35;text-align:center;text-wrap:balance">${esc(c)}</span></div>`, `cap${i}`);
          const fits = await p.evaluate(() => { const b = document.getElementById('band')!; return b.scrollHeight <= b.clientHeight && b.scrollWidth <= b.clientWidth; });
          if (!fits) overflow.push(`${name} caption ${i + 1} «${c}»`);
        }
      }
      await p.setViewportSize({ width: l.W, height: l.H });
      const card = (a: string, big: string) => `<div style="position:fixed;inset:0;${sky};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${l.W > l.H ? 26 : 40}px;text-align:center;padding:0 80px">
        <img src="${LOGO}" style="height:${l.logo * 2}px;border-radius:28px;background:#fff;padding:12px">
        <div style="font-size:${l.chipFs * 1.2}px;opacity:.85">${esc(a)}</div>
        <div style="font-size:${l.W > l.H ? 92 : 96}px;line-height:1.25;text-wrap:balance">${esc(big)}</div>
        <div style="font-size:${l.chipFs * 1.25}px;opacity:.85;direction:ltr">seentech.io</div></div>`;
      await shot(card(`الفيديو ${sc.no} من ${sc.of}`, sc.title), 'intro', false);
      await p.screenshot({ path: path.join(out, `${name}-cover.jpg`), type: 'jpeg', quality: 90 });
      const o = outroWords(sc);
      await shot(card(o.above, o.big), 'outro', false);
      await p.close();
    }
  } finally {
    await browser.close();
  }
  return { overflow };
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (invoked) {
  const [no, out] = process.argv.slice(2);
  if (!no || !out) { console.error('usage: overlays.ts <no> <outDir>'); process.exit(2); }
  drawOverlays(scenarioByNo(Number(no)), out).then((r) => { if (r.overflow.length) { console.error('does not fit:', r.overflow.join('; ')); process.exit(1); } })
    .catch((e) => { console.error(e); process.exit(1); });
}
