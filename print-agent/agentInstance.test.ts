import { afterEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';

// Print agent fix (1 January 2027): four copies ran at once; the auto-start was
// gone while the settings said it was there; the window read «null» for a code;
// and trying a test server overwrote the shop's own pairing.
const require = createRequire(import.meta.url);
const A = require('./agentInstance.js');
const DEFAULT = 'https://www.seentech.io';

const held: any[] = [];
afterEach(() => { held.splice(0).forEach((l) => l?.release()); });
const pipe = () => A.lockPath(path.join('x', String(Math.random())));

describe('one working copy', () => {
  it('a second copy of the same version does not run', async () => {
    const at = pipe();
    held.push(await A.acquireLock(at, '3.1.0', () => {}));
    expect(held[0]).toBeTruthy();
    expect(await A.acquireLock(at, '3.1.0', () => {})).toBeNull();
  });
  it('a newer copy takes over from an older one, never the other way round', async () => {
    const at = pipe();
    const old = await A.acquireLock(at, '3.9.0', () => old.release());
    const next = await A.acquireLock(at, '3.10.0', () => {});
    held.push(next);
    expect(next).toBeTruthy();
    expect(await A.acquireLock(at, '3.9.0', () => {})).toBeNull();
  });
  it('a copy that stopped leaves the place free', async () => {
    const at = pipe();
    (await A.acquireLock(at, '3.1.0', () => {})).release();
    held.push(await A.acquireLock(at, '3.1.0', () => {}));
    expect(held[0]).toBeTruthy();
  });
});

describe.skipIf(process.platform !== 'win32')('the PowerShell agent holds the place', () => {
  it('this copy gives up quietly (Windows answers EBUSY, not EADDRINUSE)', async () => {
    const at = pipe();
    const name = at.split('\\').pop();
    const ps = spawn('powershell.exe', ['-NoProfile', '-Command', `$p = New-Object System.IO.Pipes.NamedPipeServerStream('${name}', [System.IO.Pipes.PipeDirection]::InOut, 1); 'held'; Start-Sleep 20`]);
    await new Promise((r) => ps.stdout.once('data', r));
    try {
      expect(await A.acquireLock(at, '3.1.0', () => {})).toBeNull();
    } finally { ps.kill(); }
  }, 20_000);
});

describe('the settings folder', () => {
  const base = path.join('L', 'SeenPrintAgent');
  it('the shop server: the usual folder', () => {
    expect(A.configDirFor(base, null, '', DEFAULT)).toBe(base);
    expect(A.configDirFor(base, `${DEFAULT}/`, '', DEFAULT)).toBe(base);
  });
  it('a test server: its own folder, so the shop stays paired', () => {
    expect(A.configDirFor(base, 'https://test.example.com/', DEFAULT, DEFAULT)).toBe(path.join(base, 'test.example.com'));
  });
  it('a shop already on its own server keeps the usual folder', () => {
    expect(A.configDirFor(base, 'https://own.example.com', 'https://own.example.com', DEFAULT)).toBe(base);
  });
});

describe('the code in the window', () => {
  it('a code, with how long it lives', () => {
    expect(A.codeLines('K7M2QX').join('\n')).toMatch(/K7M2QX[\s\S]*10 دقائق/);
  });
  it('never «null»: a server with no code for a paired station says it in words', () => {
    for (const none of [null, undefined, '', 'null']) {
      const text = A.codeLines(none).join('\n');
      expect(text).not.toMatch(/null|undefined/);
      expect(text).toContain('مقترن');
    }
  });
});

describe('the Windows logon task', () => {
  const xml = A.taskXml({ user: 'PC\\a&b', exe: "C:\\O'Neil & co\\agent.exe", args: ['--background'] });
  it('no three-day limit, and it starts on battery', () => {
    expect(xml).toContain('<ExecutionTimeLimit>PT0S</ExecutionTimeLimit>');
    expect(xml).toContain('<DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>');
    expect(xml).toContain('<StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>');
  });
  it('for this user only, every character safe', () => {
    expect(xml).toContain('<UserId>PC\\a&amp;b</UserId>');
    expect(xml).toContain("&amp; 'C:\\O''Neil &amp; co\\agent.exe' '--background'");
  });
});
