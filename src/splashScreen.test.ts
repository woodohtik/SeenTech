import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// seen-splash-pickers-style-groups-google-signup-task.md, phase 1: refreshing
// the page showed a hand-drawn squiggle in a blue square, not Seen's logo.
const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const splash = html.slice(html.indexOf('<div id="seen-splash"'), html.indexOf('<p class="seen-static-desc"'));

describe('the loading screen (index.html)', () => {
  it("shows Seen's logo, its place held (72x72), as decoration under the screen's label", () => {
    expect(splash).toMatch(/<img src="\/icon-192\.png" width="72" height="72" alt="">/);
    expect(splash).toContain('aria-label="جاري تحميل نظام سين"');
    expect(splash).toContain('سِين');
  });

  it('no squiggle, no blue square behind it', () => {
    expect(splash).not.toContain('<svg');
    expect(splash).not.toContain('class="mark"');
    expect(html).not.toMatch(/#seen-splash \.mark\{/);
  });

  it('the logo is fetched with the first paint, and is a file, not base64 in the page', () => {
    expect(html).toMatch(/<link rel="preload" as="image" href="\/icon-192\.png"/);
    expect(html).not.toMatch(/data:image\/png;base64/);
  });
});
