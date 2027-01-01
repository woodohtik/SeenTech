'use strict';
/**
 * What one agent on one computer needs (print agent fix, 1 January 2027):
 * a single working copy, its settings folder, the logon task, and the code's
 * text. No printing and no server here; seen-print-agent.js uses it.
 */
const net = require('net');
const path = require('path');
const crypto = require('crypto');

const isNewer = (a, b) => {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

/* ---------------- one working copy ----------------
 * The copy that prints holds a local pipe named after its settings folder.
 * Windows frees it when the process ends, however it ends. A newer version
 * asks the holder to leave; the same or an older one gives up. */
const lockPath = (configDir) => {
  const id = crypto.createHash('sha256').update(path.resolve(configDir).toLowerCase()).digest('hex').slice(0, 24);
  return process.platform === 'win32' ? `\\\\.\\pipe\\seen-print-agent-${id}` : path.join(require('os').tmpdir(), `seen-print-agent-${id}.sock`);
};

const listen = (at, version, onReplaced) => new Promise((resolve, reject) => {
  const server = net.createServer((s) => {
    s.on('error', () => {});
    s.once('data', (d) => {
      if (!isNewer(d, version)) return s.end('stay');
      s.end('leave', () => onReplaced());
    });
  });
  server.once('error', reject);
  server.listen(at, () => resolve({ release: () => server.close() }));
});

const askHolder = (at, version) => new Promise((resolve) => {
  const s = net.connect(at, () => s.write(version));
  const done = (v) => { s.destroy(); resolve(v); };
  s.setTimeout(2000, () => done('stay'));
  s.once('data', (d) => done(String(d)));
  s.once('error', (e) => done(e.code === 'ECONNREFUSED' ? 'dead' : e.code === 'ENOENT' ? 'gone' : 'stay'));
  s.once('close', () => done('stay'));
});

/** The lock, or null when a copy of this version (or a newer one) works already. */
const acquireLock = async (at, version, onReplaced) => {
  for (let i = 0; i < 20; i++) {
    try {
      return await listen(at, version, onReplaced);
    } catch (e) {
      if (e.code === 'EBUSY') return null; // the PowerShell agent holds it
      if (e.code !== 'EADDRINUSE') throw e;
    }
    const answer = await askHolder(at, version);
    if (answer === 'stay') return null;
    if (answer === 'dead') require('fs').rmSync(at, { force: true }); // a socket file left by a crash (not Windows)
    await new Promise((r) => setTimeout(r, 200));
  }
  return null;
};

/* ---------------- the settings folder ---------------- */
const hostOf = (url) => {
  try { return new URL(/^https?:/i.test(url) ? url : `https://${url}`).host.toLowerCase(); } catch { return ''; }
};

/** --server with another server than the shop's: a folder of its own. */
const configDirFor = (base, cliServer, savedServer, defaultServer) => {
  const host = cliServer ? hostOf(cliServer) : '';
  if (!host || host === hostOf(defaultServer) || (savedServer && host === hostOf(savedServer))) return base;
  return path.join(base, host.replace(/[^a-z0-9.-]/g, '_'));
};

/* ---------------- the code's text ---------------- */
const codeLines = (pairCode) => {
  const code = pairCode && pairCode !== 'null' ? String(pairCode) : '';
  if (!code) return [
    '  هذا الجهاز مقترن من قبل، وما عند السيرفر رمز جديد له الآن.',
    '  لاقتران متصفح آخر: اضغط «إلغاء الاقتران» من الجهاز المقترن، ثم Enter هنا.',
  ];
  return [
    '  ┌────────────────────────────────────────────────────────┐',
    '  │  رمز الاقتران — أدخله في: إعدادات الطابعة ← اقتران     │',
    '  │                                                        │',
    `  │                    ${code.padEnd(8)}                            │`,
    '  └────────────────────────────────────────────────────────┘',
    '  الرمز يعمل مرة واحدة، خلال 10 دقائق.',
  ];
};

/* ---------------- the Windows logon task ----------------
 * From XML, not /SC ONLOGON: that one stops the task after three days and
 * does not start it on battery, and needs rights some computers refuse. */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const psQuote = (s) => `'${String(s).replace(/'/g, "''")}'`;
const taskXml = ({ user, exe, args }) => {
  const command = `-NoProfile -WindowStyle Hidden -Command "& ${[exe, ...args].map(psQuote).join(' ')}"`;
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <Triggers><LogonTrigger><Enabled>true</Enabled><UserId>${esc(user)}</UserId></LogonTrigger></Triggers>
  <Principals><Principal id="Author"><UserId>${esc(user)}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
  </Settings>
  <Actions Context="Author"><Exec><Command>powershell.exe</Command><Arguments>${esc(command)}</Arguments></Exec></Actions>
</Task>
`;
};

module.exports = { isNewer, lockPath, acquireLock, configDirFor, codeLines, taskXml };
