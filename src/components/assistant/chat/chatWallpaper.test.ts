import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WALL_DARK_URL, WALL_LIGHT_URL, WALL_SIZE_PX, wallpaperStyle } from './chatWallpaper';

// seen-salem-employee-task.md, phase 2, item 5: the founder's new pattern -- 34 drawings in 420px, from
// docs/tasks/reference/seen-salem-wall2-light.svg and -dark.svg -- loaded with the chat, not in the bundle.
const file = (url: string) => readFileSync(join(__dirname, '../../../../public', url), 'utf8');

describe('the chat\'s pattern', () => {
  it('420px, two files the chat loads', () => {
    expect(WALL_SIZE_PX).toBe(420);
    expect(WALL_LIGHT_URL).toMatch(/^\/assets\/salem\/wall-light\.v\d+\.svg$/);
    expect(WALL_DARK_URL).toMatch(/^\/assets\/salem\/wall-dark\.v\d+\.svg$/);
    expect(wallpaperStyle).toEqual({ '--sc-wall-light': `url("${WALL_LIGHT_URL}")`, '--sc-wall-dark': `url("${WALL_DARK_URL}")`, '--sc-wall-size': '420px' });
  });

  it('34 drawings, the same in light and dark, only the stroke differs; no metadata', () => {
    const light = file(WALL_LIGHT_URL);
    const dark = file(WALL_DARK_URL);
    const drawings = new Set(Array.from(light.matchAll(/<g transform="[^"]*">(.*?)<\/g>/g), (m) => m[1]));
    expect(drawings.size).toBe(34);
    expect(light).toContain('width="420" height="420"');
    expect(light).toContain('stroke="#6B5638" stroke-opacity=".17"');
    expect(dark).toContain('stroke="#ffffff" stroke-opacity=".07"');
    expect(light.replace(/stroke="[^"]*" stroke-opacity="[^"]*"/, '')).toBe(dark.replace(/stroke="[^"]*" stroke-opacity="[^"]*"/, ''));
    expect(light).not.toContain('metadata');
    expect(light.length).toBeLessThan(20_000);
  });
});
