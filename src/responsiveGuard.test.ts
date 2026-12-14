import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { contentFiles, PRINT, SHELL } from '../scripts/responsive/content-files.mjs';

/**
 * seen-responsive-layout-task.md, kept true after the task:
 *   - content decides by the content's width, not the window's (Phase 3);
 *   - no readable text under 14px (acceptance criterion 4);
 *   - no letter-spacing on Arabic (DESIGN.md §2, criterion 4).
 * Each exception is listed here with its reason, as the task asks.
 */
const ROOT = path.resolve(__dirname, '..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

function sourceFiles(dir = path.join(ROOT, 'src'), out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx$/.test(name) && !/\.test\.tsx$/.test(name)) out.push(path.relative(ROOT, full).replace(/\\/g, '/'));
  }
  return out;
}
const isPrint = (file: string) => (PRINT as RegExp[]).some((re) => re.test(file));

/**
 * A help clip's scene is a small drawing of a screen (seen-help-clips-task.md: «مساحة 356×210 تتكبّر بـ transform:
 * scale»), its words sized as the drawing's, as in the approved mockup. The words to read are the line under it, at
 * text-sm; enlarged (760px) the drawing doubles.
 */
const DRAWN = [/^src\/components\/help\/clips\/mini\.tsx$/, /^src\/components\/help\/clips\/scenes\//];

/**
 * The customer's own pages (order tracking, measurements link, partner
 * referrals): outside the app and its shell, with their own theme
 * (publicTrackingTheme.css). Not in this task's screens; their inline sizes
 * are left for their own pass.
 */
const PUBLIC_PAGES = [/^src\/components\/public\//, /^src\/components\/customer\//];

/** Letter-spacing kept on purpose: each spreads the digits of a code being typed, never Arabic text. */
const SPACED_DIGITS: Record<string, number> = {
  'src/components/PinLogin.tsx': 2, // new PIN, confirm PIN
  'src/components/ForcePinSetup.tsx': 2, // new PIN, confirm PIN
  'src/components/AddEmployeeModal.tsx': 1, // the employee's PIN
  'src/components/staff/PinSetModal.tsx': 1, // the PIN field (moved out of Staff.tsx, seen-split-large-files-task.md)
  'src/components/staff/StaffFormModal.tsx': 1, // the new member's PIN field (moved out of Staff.tsx)
  'src/components/TwoFactorSetup.tsx': 1, // the six-digit code
  'src/components/TwoFactorChallenge.tsx': 1, // the six-digit code
  'src/components/PrinterSettings.tsx': 1, // the printer's pairing code
};

/**
 * Text at 12px kept on purpose, a count for each file: seen-piece-measure-fit-screen-task.md asks for it by
 * name, so a piece's measurements and preferences fit a screen with no scroll. The value itself is never small.
 */
const SMALL_ON_PURPOSE: Record<string, number> = {
  'src/components/measurements/compact/CompactFigure.tsx': 2, // a measurement's 96x48 box on the drawing: its number and name (phase 2: «الرقم والاسم بخط 12»)
  'src/components/measurements/compact/PrefCards.tsx': 1, // a preference's card: its group's name over the choice (phase 3: «اسم المجموعة بخط صغير»)
};

/**
 * A content screen's part that no screen shows today, kept by a decision (src/deadFiles.test.ts, KEPT_ON_PURPOSE):
 * it was written for the content area and goes back inside one, so its content-width variants are right.
 */
const KEPT_OFF_SCREEN = ['src/components/home/OwnerAttention.tsx'];

/**
 * The phone's shell is the window's (seen-mobile-first-task.md): under 1024px of window (isMobileShell, the
 * sidebar's own line) the top bar, the bottom bar and the lists' cards; from it, the sidebar and the tables.
 * What shows only with the one or the other follows the window too -- show or hide at lg, nothing else.
 */
const SHELL_SWITCH = /(?<=["'`\s])lg:(hidden|block)\b/g;

describe('responsive guard', () => {
  it('content screens use the content-width variants, not the window ones', () => {
    const found: string[] = [];
    for (const file of contentFiles() as string[]) {
      read(file).split('\n').forEach((line, i) => {
        if (/(?<=["'`\s:(])(sm|md|lg|xl|2xl):(?=[a-zA-Z[\-!@*])/.test(line.replace(SHELL_SWITCH, ''))) found.push(`${file}:${i + 1}`);
      });
    }
    expect(found, 'inside the content area, use main-640: main-720: main-900: main-1024: main-1280: (index.css)').toEqual([]);
  });

  it('outside the content area, nothing uses the content-width variants (there is no data-main there)', () => {
    const content = new Set(contentFiles() as string[]);
    const found = sourceFiles()
      .filter((f) => !content.has(f) && !(SHELL as string[]).includes(f) && !KEPT_OFF_SCREEN.includes(f))
      .filter((f) => /(^|["'`\s:])main-(480|640|720|900|1024|1280):/.test(read(f)));
    expect(found, 'pages with no layout would stay in their phone layout').toEqual([]);
  });

  it('a screen inside a layout has no h1 of its own: the layout holds the one h1', () => {
    const found = (contentFiles() as string[]).filter((f) => /<h1[\s>]/.test(read(f)));
    expect(found).toEqual([]);
  });

  it('no text under 14px on screen (print documents set their own sizes)', () => {
    const found: string[] = [];
    const kept: Record<string, number> = {};
    for (const file of sourceFiles().filter((f) => !isPrint(f) && !DRAWN.some((re) => re.test(f)))) {
      read(file).split('\n').forEach((line, i) => {
        if (!/(?<![\w-])(?:[a-z0-9-]+:)*text-(?:\[(?:[0-9]|1[0-3])(?:\.\d+)?px\]|xs)(?![\w-])/.test(line)) return;
        if (file in SMALL_ON_PURPOSE) kept[file] = (kept[file] ?? 0) + 1; else found.push(`${file}:${i + 1}`);
      });
    }
    expect(found, 'the smallest readable size is text-sm (14px)').toEqual([]);
    expect(kept, 'the listed exceptions, no more and no fewer').toEqual(SMALL_ON_PURPOSE);
  });

  it('no inline size under 14px either (chart labels, style objects)', () => {
    const found: string[] = [];
    for (const file of sourceFiles().filter((f) => !isPrint(f) && !PUBLIC_PAGES.some((re) => re.test(f)))) {
      read(file).split('\n').forEach((line, i) => {
        if (/fontSize: ?['"]?([0-9]|1[0-3])(\.[0-9]+)?(px)?['"]?\s*[,}]/.test(line)) found.push(`${file}:${i + 1}`);
      });
    }
    expect(found).toEqual([]);
  });

  it('no letter-spacing, except on spread-out digits of a code', () => {
    const counts: Record<string, number> = {};
    for (const file of sourceFiles().filter((f) => !isPrint(f))) {
      const n = (read(file).match(/(?<![\w-])(?:[a-z0-9-]+:)*tracking-[a-z0-9[]/g) || []).length;
      if (n) counts[file] = n;
    }
    expect(counts).toEqual(SPACED_DIGITS);
  });
});
