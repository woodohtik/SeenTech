import { describe, expect, test } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// seen-permissions-audit-2026-12-10-task.md, phase 3: the stock ledger is only
// ever added to. The database has no delete or update policy for it (a client
// request touches nothing), so a screen that "deletes" ledger rows only looks
// like it works. No code under src/ asks for it.
function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

describe('the stock ledger is append-only in the app', () => {
  test('no screen or service deletes or updates stock_ledger rows', () => {
    const hits: string[] = [];
    for (const f of files(path.resolve(__dirname, '../..'))) {
      const src = fs.readFileSync(f, 'utf8');
      const re = /from\(\s*["'`]stock_ledger["'`]\s*\)\s*\.(delete|update|upsert)\(/g;
      for (const m of src.matchAll(re)) hits.push(`${path.relative(process.cwd(), f)}: .${m[1]}()`);
    }
    expect(hits).toEqual([]);
  });
});
