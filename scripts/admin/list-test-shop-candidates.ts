/**
 * Shops that look like test shops and are not marked is_test yet
 * (seen-superadmin-audit-2026-12-10-task.md, phase 2 item 3).
 *
 *   npx tsx scripts/admin/list-test-shop-candidates.ts                  # the linked project (staging)
 *   npx tsx scripts/admin/list-test-shop-candidates.ts --project-ref X  # another project (the founder, on production)
 *
 * Read only: one SELECT, printed to the terminal and nowhere else. Marking a
 * shop is the founder's decision, made by hand after reading the list:
 *   update tenants set is_test = true where id in (...);
 * The rule is isTestShopCandidate (src/lib/adminShopFlags.ts): an email with
 * +test, +qaverify, +5 or +saleem; a name with تست, اختبار or test.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isTestShopCandidate } from '../../src/lib/adminShopFlags';

const QUERY = `
select id, name, owner_email, created_at::date as joined, plan_id, subscription_status
  from public.tenants
 where not coalesce(is_test, false) and trashed_at is null
 order by created_at;`;

interface Shop { id: string; name: string | null; owner_email: string | null; joined: string; plan_id: string | null; subscription_status: string | null }

const args = process.argv.slice(2);
const refAt = args.indexOf('--project-ref');
const target = refAt >= 0 ? ['--linked', '--project-ref', args[refAt + 1]] : ['--linked'];

const file = path.join(tmpdir(), `test-shop-candidates-${process.pid}.sql`);
writeFileSync(file, QUERY);
const out = execFileSync('npx', ['supabase', 'db', 'query', ...target, '--file', file, '--output-format', 'json'], {
  encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32',
});
const start = out.indexOf('{') >= 0 && (out.indexOf('[') < 0 || out.indexOf('{') < out.indexOf('[')) ? out.indexOf('{') : out.indexOf('[');
const parsed = JSON.parse(out.slice(start, Math.max(out.lastIndexOf('}'), out.lastIndexOf(']')) + 1));
const rows: Shop[] = Array.isArray(parsed) ? parsed : parsed.rows;

const candidates = rows.filter((r) => isTestShopCandidate({ ownerEmail: r.owner_email, name: r.name }));
console.log(`${candidates.length} of ${rows.length} shops look like test shops (not marked is_test):`);
for (const c of candidates) console.log(`${c.id}  ${c.joined}  ${c.plan_id ?? '-'}/${c.subscription_status ?? '-'}  ${c.name ?? ''}  <${c.owner_email ?? ''}>`);
if (candidates.length) console.log(`\nTo mark them (after checking each one):\nupdate public.tenants set is_test = true where id in (${candidates.map((c) => `'${c.id}'`).join(', ')});`);
