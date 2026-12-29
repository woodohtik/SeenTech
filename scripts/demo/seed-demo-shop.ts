/**
 * seen-demo-shop-task.md, phase 1: fills «سين للخياطة (ديمو)».
 *
 *   npx tsx scripts/demo/seed-demo-shop.ts --tenant <shop id> [--reset] [--project-ref <ref>] [--profile training|showcase]
 *
 * --profile training (the default) is the training shop below, as it always was. --profile showcase
 * (seen-showcase-shop-task.md) fills «سين للخياطة», the shop shown to customers: 90 days of a real shop
 * through the system's own functions (scripts/demo/showcase/), on a shop marked «محل عرض» only.
 *
 * Through the Supabase CLI (`db query --linked`), as the database's own user:
 * no service key, no secret, nothing to put in .env. It reads the shop first
 * and writes nothing unless it is a test shop (is_test) of men's tailoring,
 * tax on, no PIN. Until the founder adds the six employees (accounts, no
 * PIN) the owner does their part; a --reset afterwards gives each their own.
 * Then one transaction (scripts/demo/demoSql.ts): with --reset the shop's
 * data is deleted and filled again, the same each time; never an account, a
 * password, a PIN, a staff row or a setting.
 * The steps for the founder: scripts/demo/README.md.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTenantId, notes, precheckSql, refusals, seedSql, summarySql, type Precheck } from './demoSql';
import { showcaseNotes, showcasePrecheckSql, showcaseRefusals, showcaseSeedSql, showcaseSummarySql, type ShowcasePrecheck } from './showcase/showcaseSql';

export type Profile = 'training' | 'showcase';
export interface Args { tenant: string; reset: boolean; projectRef: string | null; profile: Profile }

export function parseArgs(argv: string[]): Args {
  const at = (flag: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] ?? '' : null; };
  const tenant = at('--tenant');
  if (!tenant) throw new Error('usage: npx tsx scripts/demo/seed-demo-shop.ts --tenant <shop id> [--reset] [--project-ref <ref>] [--profile training|showcase]');
  const projectRef = at('--project-ref');
  if (projectRef !== null && !/^[a-z0-9]{20}$/.test(projectRef)) throw new Error('--project-ref is the project\'s 20-letter ref');
  const profile = at('--profile') ?? 'training';
  if (profile !== 'training' && profile !== 'showcase') throw new Error('--profile is training or showcase');
  return { tenant: assertTenantId(tenant), reset: argv.includes('--reset'), projectRef, profile };
}

/** One SQL file through the CLI; the rows it gave. */
function query(sql: string, projectRef: string | null): any[] {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'seen-demo-')), 'q.sql');
  fs.writeFileSync(file, sql);
  try {
    const args = ['supabase', 'db', 'query', '--linked', ...(projectRef ? ['--project-ref', projectRef] : []), '--file', file];
    const out = execFileSync('npx', args, { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 });
    return JSON.parse(out.slice(out.indexOf('{'))).rows ?? [];
  } catch (e: any) {
    const text = String(e?.stdout || '') + String(e?.stderr || '') || String(e?.message || e);
    const said = text.match(/ERROR:\s+[0-9A-Z]{5}:\s+([^\\\n"]+)/);
    throw new Error(said ? said[1] : text.slice(-600));
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
}

/** The showcase shop: refused unless it is marked «محل عرض»; otherwise filled, checked, and summed up. */
function showcase(args: Args): number {
  const shop = query(showcasePrecheckSql(args.tenant), args.projectRef)[0]?.shop as ShowcasePrecheck;
  const no = showcaseRefusals(shop, { reset: args.reset });
  if (no.length) {
    console.error('ما كتبت شي في المحل:');
    for (const line of no) console.error(`  - ${line}`);
    return 1;
  }
  for (const line of showcaseNotes(shop)) console.log(`ملاحظة: ${line}`);
  console.log(args.reset ? 'أمسح بيانات محل العرض وأعبّيه من جديد بتواريخ اليوم…' : 'أعبّي محل العرض…');
  query(showcaseSeedSql(args.tenant, { reset: args.reset }), args.projectRef);
  console.log(JSON.stringify(query(showcaseSummarySql(args.tenant), args.projectRef)[0]?.showcase, null, 2));
  return 0;
}

export function main(argv: string[]): number {
  const args = parseArgs(argv);
  if (args.profile === 'showcase') return showcase(args);
  const shop = query(precheckSql(args.tenant), args.projectRef)[0]?.shop as Precheck;
  const no = refusals(shop, { reset: args.reset });
  if (no.length) {
    console.error('ما كتبت شي في المحل:');
    for (const line of no) console.error(`  - ${line}`);
    return 1;
  }
  for (const line of notes(shop)) console.log(`ملاحظة: ${line}`);
  console.log(args.reset ? 'أمسح بيانات المحل التجريبي وأعبّيه من جديد…' : 'أعبّي المحل التجريبي…');
  query(seedSql(args.tenant, { reset: args.reset }), args.projectRef);
  console.log(JSON.stringify(query(summarySql(args.tenant), args.projectRef)[0]?.demo, null, 2));
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try { process.exit(main(process.argv.slice(2))); } catch (e: any) { console.error(e?.message || e); process.exit(1); }
}
