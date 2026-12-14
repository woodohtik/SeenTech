/**
 * The review sheet of a finished video (seen-customer-videos-fix-task.md, ف5): one shot of each step, taken
 * at the middle of its time (no moments picked at random), with the step's number and words under it, so a
 * shot that does not show what its words say is seen at once. ffmpeg takes the shots; the browser lays them
 * out with the videos' own font.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { INTRO_S, run } from './compose';
import type { Kind } from './overlays';
import type { Timeline } from './record';
import { middleOf } from './timing';

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The times in the finished video (after its start card) at which each step is shown. */
export const sheetTimes = (tl: Pick<Timeline, 'caps'>): number[] => tl.caps.map((c) => INTRO_S + middleOf(c));

export async function reviewSheet(video: string, tl: Timeline, kind: Kind, out: string, title: string): Promise<string> {
  const work = `${out}.work`;
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const width = kind === 'wide' ? 760 : 360;
  const shots = sheetTimes(tl).map((t, k) => {
    const file = path.join(work, `step-${k}.jpg`);
    run('ffmpeg', ['-ss', t.toFixed(3), '-i', video, '-frames:v', '1', '-vf', `scale=${width}:-2:flags=lanczos`, '-q:v', '3', file]);
    return { file, t };
  });
  const font = `data:font/ttf;base64,${fs.readFileSync(path.join(REPO, 'public/fonts/IBMPlexSansArabic-SemiBold.ttf')).toString('base64')}`;
  const img = (f: string) => `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;
  const cols = kind === 'wide' ? 2 : 4;
  const html = `<style>@font-face{font-family:T;src:url(${font})}*{margin:0;box-sizing:border-box}
    body{font-family:T;direction:rtl;background:#fff;color:#0e2a42;padding:24px;width:${cols * (width + 24) + 24}px}
    h1{font-size:26px;margin-bottom:16px}.grid{display:grid;grid-template-columns:repeat(${cols},${width}px);gap:24px}
    figure{border:1px solid #cbd5e1;border-radius:10px;overflow:hidden}img{display:block;width:100%}
    figcaption{padding:10px 12px;font-size:20px;line-height:1.4}figcaption small{color:#64748b;font-size:15px;margin-inline-start:8px}</style>
    <h1>${esc(title)}</h1><div class="grid">${tl.caps.map((c, k) => `<figure><img src="${img(shots[k].file)}">
      <figcaption>${c.i + 1}. ${esc(c.text)}<small>${shots[k].t.toFixed(1)} ث</small></figcaption></figure>`).join('')}</div>`;
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: cols * (width + 24) + 48, height: 600 } });
    await p.setContent(html);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: out, fullPage: true });
  } finally {
    await browser.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
  return out;
}
