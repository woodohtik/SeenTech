/**
 * What the composer draws over the recorded page (seen-customer-videos-fix-task.md, ف1), as pictures made in
 * the browser at the page's own device scale, so they sit on its pixels exactly:
 *  - the pointer: the arrow on a wide screen, a round touch on a phone;
 *  - the ring of a press, 15 pictures for its half second;
 *  - each spotlight: the page dimmed by 38% everywhere but the element and 8 px around it (radius 16),
 *    with a 3 px light-blue ring: `box-shadow: 0 0 0 9999px rgba(8,30,45,.38), 0 0 0 3px #38bdf8`.
 * No picture library: Playwright draws them, ffmpeg lays them on (compose.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import type { Mode } from './record';
import { SPOT_RADIUS, type Rect, type View } from './timing';

/** Where the pointer's point is in its picture (CSS px), and the size of each picture. */
export const SPRITE = {
  arrow: { w: 30, h: 36, tipX: 3.4, tipY: 3.4 },
  touch: { w: 40, h: 40, tipX: 20, tipY: 20 },
  ring: { w: 64, h: 64, frames: 15 },
} as const;

export async function drawSprites(mode: Mode, view: View, out: string): Promise<void> {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ deviceScaleFactor: view.dsf, viewport: { width: 64, height: 64 } });
    const shot = async (w: number, h: number, html: string, file: string) => {
      await p.setViewportSize({ width: w, height: h });
      await p.setContent(`<style>*{margin:0}html,body{background:transparent}</style>${html}`);
      await p.screenshot({ path: path.join(out, file), omitBackground: true });
    };
    const a = SPRITE.arrow; const tch = SPRITE.touch;
    if (mode === 'desktop') {
      await shot(a.w, a.h, `<svg style="position:absolute;left:2px;top:2px;filter:drop-shadow(1.5px 2px 1.5px rgba(0,0,0,.35))" width="22" height="28" viewBox="0 0 16 20">
        <path d="M1 1l13 9-6 1 3.5 7-2.6 1.2L5.5 12 1 16z" fill="#0e2a42" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/></svg>`, 'pointer.png');
    } else {
      await shot(tch.w, tch.h, `<div style="position:absolute;left:3px;top:3px;width:34px;height:34px;box-sizing:border-box;border-radius:50%;background:rgba(15,110,150,.28);border:2px solid rgba(15,110,150,.8)"></div>`, 'pointer.png');
    }
    const r = SPRITE.ring;
    for (let k = 0; k < r.frames; k++) {
      const u = k / (r.frames - 1); const rad = 6 + 22 * u;
      await shot(r.w, r.h, `<div style="position:absolute;left:${r.w / 2 - rad}px;top:${r.h / 2 - rad}px;width:${rad * 2}px;height:${rad * 2}px;box-sizing:border-box;border-radius:50%;border:3px solid rgba(15,110,150,${(0.9 * (1 - u)).toFixed(3)})"></div>`, `ring-${String(k).padStart(2, '0')}.png`);
    }
  } finally {
    await browser.close();
  }
}

/** One picture for each spotlight, the size of the page's frame: spot-0.png, spot-1.png... */
export async function drawSpots(spots: Array<{ rect: Rect }>, view: View, out: string): Promise<string[]> {
  fs.mkdirSync(out, { recursive: true });
  if (!spots.length) return [];
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ deviceScaleFactor: view.dsf, viewport: { width: view.width, height: view.height } });
    const files: string[] = [];
    for (const [k, s] of spots.entries()) {
      const r = s.rect;
      await p.setContent(`<style>*{margin:0}html,body{background:transparent;overflow:hidden}</style>
        <div style="position:fixed;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;border-radius:${SPOT_RADIUS}px;box-shadow:0 0 0 9999px rgba(8,30,45,.38),0 0 0 3px #38bdf8"></div>`);
      const file = path.join(out, `spot-${k}.png`);
      await p.screenshot({ path: file, omitBackground: true });
      files.push(file);
    }
    return files;
  } finally {
    await browser.close();
  }
}
