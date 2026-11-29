import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

// seen-vercel-usage-print-agent-task.md, phase 2 and acceptance 2: no fast
// loop, in both agents -- whatever the reply (204, 404, 409, 410, 500, 200
// with no job, a dropped connection), the next request is at least 2 s after
// the last one started. In the direct mode: every 2 s, 3 s after two idle
// minutes, 1 s right after a job.
process.env.SEEN_AGENT_TEST = '1';
const require = createRequire(import.meta.url);
const { nextDelayMs } = require('./seen-print-agent.js');

const QUICK = 50; // the reply came 50 ms after the request
const NO_JOB_REPLIES = ['empty', 'reregister', 'error', 'network'] as const;

describe('the JavaScript agent', () => {
  for (const mode of ['legacy', 'direct'] as const) {
    for (const outcome of NO_JOB_REPLIES) {
      it(`${mode}, a quick «${outcome}»: at least 2 s before the next request`, () => {
        expect(QUICK + nextDelayMs({ mode, outcome, elapsedMs: QUICK, idleMs: 0, fails: 1 })).toBeGreaterThanOrEqual(2000);
      });
    }
  }
  it('the old long poll that waited its 25 s asks again at once', () => {
    expect(nextDelayMs({ mode: 'legacy', outcome: 'empty', elapsedMs: 25_000, idleMs: 0, fails: 0 })).toBe(0);
  });
  it('direct: every 2 s, 3 s after two idle minutes, 1 s after a job', () => {
    expect(nextDelayMs({ mode: 'direct', outcome: 'empty', elapsedMs: 100, idleMs: 30_000, fails: 0 })).toBe(1900);
    expect(nextDelayMs({ mode: 'direct', outcome: 'empty', elapsedMs: 100, idleMs: 121_000, fails: 0 })).toBe(2900);
    expect(nextDelayMs({ mode: 'direct', outcome: 'job', elapsedMs: 100, idleMs: 0, fails: 0 })).toBe(900);
  });
  it('failures back off: 3 s a failure, a minute at most', () => {
    expect(nextDelayMs({ mode: 'direct', outcome: 'network', elapsedMs: 0, idleMs: 0, fails: 4 })).toBe(12_000);
    expect(nextDelayMs({ mode: 'legacy', outcome: 'error', elapsedMs: 0, idleMs: 0, fails: 50 })).toBe(60_000);
  });
});

// The PowerShell agent's same rule (Get-NextDelayMs), run in pwsh when there is one.
const shell = ['pwsh', 'powershell'].find((s) => spawnSync(s, ['-NoProfile', '-Command', '1'], { encoding: 'utf8' }).status === 0);
describe.skipIf(!shell)('the PowerShell agent', () => {
  const ps1 = path.resolve(__dirname, 'seen-print-agent.ps1');
  const run = (args: string) => {
    const script = `$ast = [System.Management.Automation.Language.Parser]::ParseFile('${ps1.replace(/'/g, "''")}', [ref]$null, [ref]$null);
$fn = $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Get-NextDelayMs' }, $true) | Select-Object -First 1;
Invoke-Expression $fn.Extent.Text; Get-NextDelayMs ${args}`;
    const r = spawnSync(shell!, ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' });
    return Number(r.stdout.trim());
  };
  for (const mode of ['legacy', 'direct'] as const) {
    for (const outcome of NO_JOB_REPLIES) {
      it(`${mode}, a quick «${outcome}»: at least 2 s before the next request`, () => {
        expect(QUICK + run(`-Mode ${mode} -Outcome ${outcome} -ElapsedMs ${QUICK} -IdleMs 0 -Fails 1`)).toBeGreaterThanOrEqual(2000);
      });
    }
  }
  it('direct: 1 s after a job, 3 s after two idle minutes', () => {
    expect(run('-Mode direct -Outcome job -ElapsedMs 100 -IdleMs 0 -Fails 0')).toBe(900);
    expect(run('-Mode direct -Outcome empty -ElapsedMs 100 -IdleMs 121000 -Fails 0')).toBe(2900);
  });
});
