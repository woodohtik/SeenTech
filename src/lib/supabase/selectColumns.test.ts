import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ORDER_CUSTOMER_COLUMNS } from '../../components/orders/useOrderCustomers';

// Found on staging, 16 December 2026: «الطلبات» asked customers for `is_b2b`, a column that table never had. PostgREST
// refuses the whole read (400), so no order had its customer's phone, and the unit test's pretend database took any name.
// The columns a read names are held here against the ones the migrations make.

const MIGRATIONS = 'supabase/migrations';
const NAME = String.raw`(?:if\s+(?:not\s+)?exists\s+)?(?:only\s+)?(?:"?public"?\.)?"?(\w+)"?`;

/** Every table's columns, from the migrations in order: made, added, renamed, dropped. */
function tableColumns(): Map<string, Set<string>> {
  const tables = new Map<string, Set<string>>();
  const of = (t: string) => tables.get(t) ?? tables.set(t, new Set()).get(t)!;
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    const sql = readFileSync(join(MIGRATIONS, file), 'utf8').replace(/--[^\n]*/g, '').toLowerCase();
    for (const m of sql.matchAll(new RegExp(String.raw`create\s+table\s+${NAME}\s*\(([\s\S]*?)\n\s*\)\s*;`, 'g'))) {
      for (const line of m[2].split('\n')) {
        const col = /^\s*"?(\w+)"?\s+\w/.exec(line)?.[1];
        if (col && !/^(constraint|primary|foreign|unique|check|exclude|references|on)$/.test(col)) of(m[1]).add(col);
      }
    }
    for (const m of sql.matchAll(new RegExp(String.raw`alter\s+table\s+${NAME}\s([^;]*);`, 'g'))) {
      for (const a of m[2].matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?"?(\w+)"?/g)) of(m[1]).add(a[1]);
      for (const d of m[2].matchAll(/drop\s+column\s+(?:if\s+exists\s+)?"?(\w+)"?/g)) of(m[1]).delete(d[1]);
      for (const r of m[2].matchAll(/rename\s+column\s+"?(\w+)"?\s+to\s+"?(\w+)"?/g)) { of(m[1]).delete(r[1]); of(m[1]).add(r[2]); }
    }
  }
  return tables;
}

/** The table's own columns in a select: no embedded tables, no `*`, no alias, no JSON path, no cast. */
const ownColumns = (select: string): string[] => {
  let s = select;
  for (let before = ''; before !== s;) { before = s; s = s.replace(/[\w:!]+\s*\([^()]*\)/g, ''); }
  return s.split(',').map((c) => c.trim().split(':').pop()!.split('->')[0].trim()).filter((c) => /^\w+$/.test(c));
};

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});

describe('the columns a read names are columns its table has', () => {
  const tables = tableColumns();

  it("the customers of «الطلبات»'s orders", () => {
    expect(tables.get('customers'), 'the customers table is read from the migrations').toContain('phone');
    expect(ownColumns(ORDER_CUSTOMER_COLUMNS).filter((c) => !tables.get('customers')!.has(c))).toEqual([]);
  });

  it('every select written out in src', () => {
    const wrong: string[] = [];
    let seen = 0;
    for (const file of files('src')) {
      const src = readFileSync(file, 'utf8');
      // Written in the call, or in a constant of the same file.
      for (const m of src.matchAll(/\.from\('(\w+)'\)\s*\.select\(\s*(?:(['"`])([^'"`$]+)\2|([A-Za-z_]\w*)\s*[,)])/g)) {
        const known = tables.get(m[1]);
        const select = m[3] ?? new RegExp(String.raw`const ${m[4]}\s*=\s*(['"\`])([^'"\`$]+)\1`).exec(src)?.[2];
        if (!known || !select) continue;
        seen++;
        for (const c of ownColumns(select)) if (!known.has(c)) wrong.push(`${file}: ${m[1]}.${c}`);
      }
    }
    expect(seen).toBeGreaterThan(50);
    expect(wrong).toEqual([]);
  });
});
