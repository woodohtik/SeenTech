import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The staleness guard (seen-help-clips-real-task.md §4): a help clip is a recording of its screens, so when one
 * of the files it shows (its `watch` in public/help-clips/manifest.json) changes in git after the commit it was
 * recorded from, the clip may no longer match: a warning with its name («npm run clips -- <id>»). After more
 * than 30 such commits the screen has surely moved on: it fails. A clone without that commit (a shallow CI
 * checkout) cannot count, and says so.
 */
export const STALE_FAIL_AFTER = 30;

const manifest = JSON.parse(readFileSync('public/help-clips/manifest.json', 'utf8')) as { clips: Record<string, { appCommit: string; watch: string[] }> };
const git = (args: string[]) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const known = (sha: string) => { try { git(['cat-file', '-e', `${sha}^{commit}`]); return true; } catch { return false; } };

/** Commits after `since` that changed one of the paths. */
export function changesSince(since: string, paths: string[]): string[] {
  const out = git(['log', '--format=%h %s', `${since}..HEAD`, '--', ...paths]);
  return out ? out.split('\n') : [];
}

describe('the help clips are not older than their screens', () => {
  it.each(Object.entries(manifest.clips))('%s', (id, clip) => {
    if (!known(clip.appCommit)) {
      console.warn(`help clip «${id}»: its commit ${clip.appCommit.slice(0, 8)} is not in this clone (a shallow checkout); not counted`);
      return;
    }
    const changes = changesSince(clip.appCommit, clip.watch);
    if (changes.length) {
      console.warn(`help clip «${id}» may be out of date: ${changes.length} commit(s) changed its screens since it was recorded `
        + `(${changes.slice(0, 3).join('; ')}${changes.length > 3 ? '; ...' : ''}). Record it again: npm run clips -- ${id}`);
    }
    expect(changes.length, `help clip «${id}»: ${changes.length} commits changed its screens; npm run clips -- ${id}`).toBeLessThanOrEqual(STALE_FAIL_AFTER);
  });
});
