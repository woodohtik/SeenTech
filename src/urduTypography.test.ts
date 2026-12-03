import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round4-2026-12-03-task.md, T2: in Urdu the till's
// «آرڈر مکمل کریں» drew in two fonts (headings use Tajawal, which has no
// Urdu-only letters such as ک ں ے ڈ), and the shop's name in the top bar was
// cut off at the top (Nastaliq is taller than a tight line).
const css = readFileSync('src/index.css', 'utf8');

describe('Urdu typography', () => {
  it('headings use the Urdu font in Urdu', () => {
    const block = css.slice(css.indexOf('html[lang="ur"], html[data-lang="ur"] {'), css.indexOf('html[lang="ur"] body'));
    expect(block).toMatch(/--font-heading:\s*"Noto Nastaliq Urdu"/);
  });

  it('tight lines and one-line truncation leave Nastaliq room in Urdu', () => {
    expect(css).toMatch(/html\[lang="ur"\] \.leading-tight[^{]*\{[^}]*line-height:\s*1\.9/);
    expect(css).toMatch(/html\[lang="ur"\] \.truncate[^{]*\{[^}]*padding-block/);
  });
});
