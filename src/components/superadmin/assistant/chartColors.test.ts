import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// seen-assistant-admin-task.md, phase 2 item 10: blue for the replies, orange for the voice, each checked on a white
// ground, and the dark mode's own shades checked on its ground. A bar is a graphic: 3:1 at least (WCAG 1.4.11).
const css = readFileSync('src/index.css', 'utf8');
const block = (selector: RegExp) => css.slice(css.search(selector)).split('}')[0];
const color = (b: string, name: string) => /#[0-9a-f]{6}/i.exec(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(b)?.[1] ?? '')?.[0] ?? '';
function luminance(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('the chart colours', () => {
  const light = block(/:root\s*\{/), dark = block(/\.dark\s*\{/);
  it('light: the founder\'s blue and orange, on white', () => {
    expect(color(light, 'chart-replies')).toBe('#0F6E96');
    expect(color(light, 'chart-voice')).toBe('#C7701C');
    for (const n of ['chart-replies', 'chart-voice', 'chart-tests']) expect(contrast(color(light, n), '#FFFFFF'), n).toBeGreaterThanOrEqual(3);
  });
  it('dark: its own shades, on the dark ground', () => {
    const ground = color(dark, 'surface');
    expect(ground).toBe('#0F172A');
    for (const n of ['chart-replies', 'chart-voice', 'chart-tests']) expect(contrast(color(dark, n), ground), n).toBeGreaterThanOrEqual(3);
  });
  it('the replies and the voice told apart in both', () => {
    expect(contrast(color(light, 'chart-replies'), color(light, 'chart-voice'))).toBeGreaterThan(1.3);
    expect(contrast(color(dark, 'chart-replies'), color(dark, 'chart-voice'))).toBeGreaterThan(1.3);
  });
});
