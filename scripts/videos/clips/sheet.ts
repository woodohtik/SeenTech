/**
 * A help clip's review sheet (seen-help-clips-real-task.md §6): each step's picture at the middle of its time,
 * with its number and its line from ar.json under it, so a picture that does not show what its line says is seen
 * at once. The pictures come from the same frames as the clip (render.ts); the browser lays them out with the
 * app's font, as the customer videos' sheet does (../sheet.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import type { ClipFrames } from './render';

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..', '..');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function clipSheet(frames: ClipFrames, steps: Array<{ text: string; t: number; at: number }>, title: string, out: string): Promise<string> {
  const work = `${out}.work`;
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const shots: string[] = [];
  for (const [k, s] of steps.entries()) {
    const file = path.join(work, `step-${k}.jpg`);
    await frames.jpeg(s.t, file, 85);
    shots.push(file);
  }
  const font = `data:font/ttf;base64,${fs.readFileSync(path.join(REPO, 'public/fonts/IBMPlexSansArabic-SemiBold.ttf')).toString('base64')}`;
  const img = (f: string) => `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;
  const html = `<style>@font-face{font-family:T;src:url(${font})}*{margin:0;box-sizing:border-box}
    body{font-family:T;direction:rtl;background:#fff;color:#0e2a42;padding:24px;width:1536px}
    h1{font-size:26px;margin-bottom:16px}.grid{display:grid;grid-template-columns:repeat(2,720px);gap:24px}
    figure{border:1px solid #cbd5e1;border-radius:10px;overflow:hidden}img{display:block;width:100%}
    figcaption{padding:10px 12px;font-size:20px;line-height:1.4}figcaption small{color:#64748b;font-size:15px;margin-inline-start:8px}</style>
    <h1>${esc(title)}</h1><div class="grid">${steps.map((s, k) => `<figure><img src="${img(shots[k])}">
      <figcaption>${k + 1}. ${esc(s.text)}<small>${s.at.toFixed(1)} ث</small></figcaption></figure>`).join('')}</div>`;
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: 1584, height: 600 } });
    await p.setContent(html);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: out, fullPage: true });
  } finally {
    await browser.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
  return out;
}
