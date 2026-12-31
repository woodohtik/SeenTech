import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cronProblems, httpProblems } from './cronHealth';

// seen-readiness-fixes-task.md P6 (PLATFORM-20).
const now = new Date('2026-11-23T12:00:00Z');
const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
const ok = { name: 'seen_trial_lock', schedule: '*/15 * * * *', active: true, last_status: 'succeeded', last_start: ago(0.2) };

describe('cronProblems', () => {
  it('nothing to say when every job ran and succeeded', () => {
    expect(cronProblems({ pg_cron: true, jobs: [ok, { ...ok, name: 'seen_trial_purge', last_start: ago(9) }] }, now)).toEqual([]);
  });

  it('pg_cron missing is said plainly (its scheduling used to be skipped in silence)', () => {
    expect(cronProblems({ pg_cron: false, jobs: [] }, now)[0]).toMatch(/pg_cron is not installed/);
    expect(cronProblems({ pg_cron: true, jobs: [] }, now)[0]).toMatch(/no job is scheduled/);
    expect(cronProblems(null, now)[0]).toMatch(/could not be read/);
  });

  it('names a job that failed, never ran, is switched off, or went stale', () => {
    const problems = cronProblems({ pg_cron: true, jobs: [
      { ...ok, name: 'a', last_status: 'failed', last_message: 'boom' },
      { ...ok, name: 'b', last_start: null },
      { ...ok, name: 'c', active: false },
      { ...ok, name: 'd', last_start: ago(40) },
    ] }, now);
    expect(problems).toEqual(['a: last run failed (boom)', 'b: has never run', 'c: switched off', 'd: last ran 40 hours ago']);
  });
});

// seen-cron-timers-to-database-task.md, phase 1: the database calls the sweep and the ZATCA queue with pg_net.
// pg_cron sees its job succeed as soon as the request is queued; what the route answered is in pg_net's
// answers, read by app_cron_http_failures(), and platform-health goes red on any that is not 200.
describe('the database\'s calls to the routes', () => {
  it('none failed: no problem', () => {
    expect(httpProblems([])).toEqual([]);
    expect(httpProblems(null)).toEqual([]);
  });

  it('a route that answered something else, or did not answer', () => {
    const problems = httpProblems([
      { id: 3, status_code: 401, error_msg: null, created: '2026-12-23T10:05:00Z' },
      { id: 2, status_code: null, error_msg: 'Timeout of 30000 ms reached', created: '2026-12-23T10:00:00Z' },
    ]);
    expect(problems).toEqual([
      'a scheduled call to a route answered 401 (2026-12-23T10:05:00Z)',
      'a scheduled call to a route did not answer: Timeout of 30000 ms reached (2026-12-23T10:00:00Z)',
    ]);
  });

  it('many failures are one line each for the newest five, and a count', () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({ id: i, status_code: 500, error_msg: null, created: `2026-12-23T10:0${i}:00Z` }));
    const problems = httpProblems(rows);
    expect(problems).toHaveLength(6);
    expect(problems[5]).toBe('and 3 more scheduled calls that failed in the last 6 hours');
  });

  it('pg_net is called by app_cron_call only, so every answer it keeps is one of these calls\'', () => {
    const callers = readdirSync('supabase/migrations').filter((f) => /net\.http_(post|get|delete)/.test(readFileSync(`supabase/migrations/${f}`, 'utf8')));
    // Each of these defines app_cron_call itself: the first, and the one that added /api/cron/billing-renewals.
    expect(callers).toEqual(['20270310000000_cron_timers_to_database.sql', '20270325000000_moyasar_payments.sql']);
    for (const f of callers) {
      const outside = readFileSync(`supabase/migrations/${f}`, 'utf8').replace(/CREATE OR REPLACE FUNCTION public\.app_cron_call\([\s\S]*?\$function\$;|CREATE OR REPLACE FUNCTION public\.app_cron_call\([\s\S]*?\n\$\$;/g, '');
      expect(outside.replace(/--.*$/gm, ''), f).not.toMatch(/net\.http_(post|get|delete)/);
    }
  });
});
