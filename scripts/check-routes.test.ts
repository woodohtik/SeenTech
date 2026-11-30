// @vitest-environment node
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BASELINE, listRoutes, loadServerApp } from './check-routes';

// seen-split-large-files-task.md, phase 0: server.ts's routes -- methods,
// paths, middleware and their order -- stay exactly as in the baseline while
// the file is split. A route added on purpose: `npx tsx scripts/check-routes.ts --write`.
describe('server.ts routes', () => {
  it('match docs/refactor/routes-baseline.txt, line for line', async () => {
    const now = listRoutes(await loadServerApp());
    const baseline = fs.readFileSync(BASELINE, 'utf8').trimEnd().split('\n');
    expect(now).toEqual(baseline);
  }, 120_000);
});
