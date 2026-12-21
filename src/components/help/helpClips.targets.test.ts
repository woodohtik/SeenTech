import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { NAVIGATION_CONFIG } from '../../config/navigation';
import { HELP_CLIP_IDS, helpClip } from './helpClips';

// seen-help-clips-task.md, phase 3: «كل anchor موجود في المكوّن الحقيقي (نفس طريقة tourSteps.targets.test.ts)».
function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : sourceFiles(p);
    return /\.(tsx|ts)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
  });
}
const files = sourceFiles(path.resolve(__dirname, '../..')).map((f) => ({ f, code: fs.readFileSync(f, 'utf8') }));

describe('where each clip opens', () => {
  it.each(HELP_CLIP_IDS.map((id) => [id]))('%s: its anchor is in the app, and the element carries the clip', (id) => {
    const clip = helpClip(id);
    if (clip.nav) {
      // A section's clip: the sidebar's own item, by the section's id.
      expect(NAVIGATION_CONFIG.some((i) => i.id === clip.nav)).toBe(true);
      expect(clip.anchor).toBe(`[data-help="${id}"]`);
      const item = fs.readFileSync('src/components/layout/SidebarNavItem.tsx', 'utf8');
      expect(item).toContain('useHelpClip(navClip(item.id))');
      expect(item).toContain('{...help.props}');
    } else {
      // A button's clip: the tour's element, and the component that draws it takes the clip.
      expect(clip.anchor).toMatch(/^#/);
      const owner = files.find(({ code }) => code.includes(`id="${clip.anchor.slice(1)}"`));
      expect(owner, clip.anchor).toBeDefined();
      expect(owner!.code).toContain(`useHelpClip('${id}')`);
      expect(owner!.code).toContain('{...help.props}');
    }
  });

  it('the sidebar and «الطلبات» draw them through their own parts (Layout.tsx and Orders.tsx are at their size caps)', () => {
    const layout = fs.readFileSync('src/components/Layout.tsx', 'utf8');
    expect(layout).toContain('<SidebarNavItem');
    expect(layout).toMatch(/<HelpClipHost [^>]*can=/);
    expect(fs.readFileSync('src/components/Orders.tsx', 'utf8')).toContain('<NewOrderButton');
  });
});
