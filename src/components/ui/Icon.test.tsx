// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Icon } from './Icon';
import { SEEN_ICON_NAMES } from './seenIconNames';

afterEach(cleanup);

const ROOT = join(__dirname, '../../../design-system/icons');
const svgFiles = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? svgFiles(p) : f.endsWith('.svg') ? [p] : [];
});

describe('the icons of design-system/icons (seen-own-icons-task.md)', () => {
  it('every file holds a drawing: no empty icon leaves a gap', () => {
    const empty = svgFiles(ROOT).filter((p) => !/<(path|circle|rect|line|polyline|polygon|ellipse)\b/.test(readFileSync(p, 'utf8')));
    expect(empty).toEqual([]);
  });

  it('the typed list of names is the folder, both ways', () => {
    const inFolder = svgFiles(ROOT).map((p) => p.split(/[\\/]/).pop()!.replace(/\.svg$/, '')).sort();
    expect([...SEEN_ICON_NAMES].sort()).toEqual(inFolder);
  });
});

describe('Icon', () => {
  it('is hidden from a screen reader by default', () => {
    const { container } = render(<Icon name="seen-thobe" />);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });

  it('given a name, it is an image of that name', () => {
    const { getByRole } = render(<Icon name="seen-riyal" aria-label="ريال" />);
    expect(getByRole('img', { name: 'ريال' })).toBeTruthy();
  });

  it('keeps its size in a row', () => {
    const { container } = render(<Icon name="alarm" size={16} />);
    const span = container.firstElementChild as HTMLElement;
    expect(span.style.width).toBe('16px');
    expect(span.style.flexShrink).toBe('0');
    expect(span.querySelector('svg')?.getAttribute('width')).toBe('16');
  });

  it("the shop's own drawing wins over lucide's of the same name", () => {
    const { container } = render(<Icon name="printer" />);
    expect(container.firstElementChild?.hasAttribute('data-icon')).toBe(true);
  });

  it('a heavier line, when asked for, reaches the drawing', () => {
    const { container } = render(<Icon name="seen-chalk" size={12} strokeWidth={2.5} />);
    expect(container.querySelector('svg')?.getAttribute('stroke-width')).toBe('2.5');
  });
});
