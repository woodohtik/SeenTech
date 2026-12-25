import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-salem-chat-round2-task.md, item 1: Salem's chat speaks in the device's own font, like the chat
// apps; only the «س» in his picture stays in Seen's font.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('the chat font', () => {
  it('--sc-font is the device font, set on [data-salem]', () => {
    const css = read('./salem.css');
    expect(css).toContain('--sc-font: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", Tahoma, sans-serif;');
    expect(css).toMatch(/\[data-salem\] \{[^}]*font-family: var\(--sc-font\);/);
  });
  it('the panel and the profile no longer ask for Seen\'s font', () => {
    expect(read('../AssistantPanel.tsx')).not.toContain('font-sans');
    expect(read('./SalemProfile.tsx')).not.toContain('font-sans');
  });
  it('the «س» in Salem\'s picture keeps Seen\'s font', () => {
    expect(read('./SalemAvatar.tsx')).toContain('font-heading');
  });
});
