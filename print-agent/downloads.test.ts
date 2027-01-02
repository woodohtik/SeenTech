import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Print agent fix (1 January 2027): the site asked shops to update to version 3
// while its download was still 2.2.0, so each download gave the same old file.
const root = path.resolve(__dirname, '..');
const versionIn = (text: string) => /(?:const|var|let) VERSION = ["']([\d.]+)["']/.exec(text)?.[1];

describe('the agent the site offers', () => {
  const source = versionIn(fs.readFileSync(path.join(__dirname, 'seen-print-agent.js'), 'utf8'));
  it('the EXE is the version of the code', () => {
    const exe = fs.readFileSync(path.join(root, 'public/downloads/seen-print-agent.exe'));
    const at = ['const', 'var', 'let'].map((k) => exe.lastIndexOf(`${k} VERSION = `)).find((i) => i >= 0 && versionIn(exe.toString('latin1', i, i + 40)));
    expect(source).toBeTruthy();
    expect(at === undefined ? undefined : versionIn(exe.toString('latin1', at, at + 40))).toBe(source);
  });
  it('both agents say the same version', () => {
    const ps1 = fs.readFileSync(path.join(__dirname, 'seen-print-agent.ps1'), 'utf8');
    expect(/AGENT_VERSION = '([\d.]+)'/.exec(ps1)?.[1]).toBe(source);
  });
});
