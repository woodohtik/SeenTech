/**
 * The local Seen the videos film (seen-customer-videos-task.md), moved as it was from build.ts so the help
 * clips (clips.ts, seen-help-clips-real-task.md) film the same one: the LOCAL database only, the app built
 * with no env file at all (never .env.local) into node_modules/.cache/seen-videos-app, and served there.
 */
import { execFileSync, execSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { VIDEOS_PORT, bundleServer, portTaken } from './app';
import { assertLocalUrl } from './local';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');
const APP = path.join(ROOT, 'node_modules', '.cache', 'seen-videos-app');
const PORT = VIDEOS_PORT;
// 127.0.0.1, not localhost: on Windows localhost is ::1 first, and the server listens on IPv4.
export const SEEN_URL = `http://127.0.0.1:${PORT}`;

/** Only what a program needs to run: no keys of this machine's shell reach the app. */
export function bareEnv(extra: Record<string, string>): NodeJS.ProcessEnv {
  const keep = /^(PATH|PATHEXT|SYSTEMROOT|SYSTEMDRIVE|WINDIR|COMSPEC|TEMP|TMP|TMPDIR|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMDATA|PROGRAMFILES.*|LANG|LC_ALL|PLAYWRIGHT_BROWSERS_PATH)$/i;
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) if (keep.test(k) && v !== undefined) env[k] = v;
  return { ...env, ...extra };
}

export interface Local { url: string; anon: string; service: string; jwt: string; container: string }

export function localSupabase(): Local {
  let out = '';
  try {
    out = execSync('npx supabase status -o env', { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    throw new Error('the local database is not running. Start it with `npx supabase start -x studio,imgproxy` (Docker Desktop, with WSL 2 on Windows), then run this again.');
  }
  const get = (k: string) => out.match(new RegExp(`^${k}="?([^"\\r\\n]*)"?`, 'm'))?.[1] ?? '';
  const url = assertLocalUrl(get('API_URL'), 'the Supabase API_URL');
  const container = execFileSync('docker', ['ps', '--filter', 'name=supabase_db_', '--format', '{{.Names}}'], { encoding: 'utf8' }).trim().split(/\s+/)[0] ?? '';
  const local = { url, anon: get('ANON_KEY'), service: get('SERVICE_ROLE_KEY'), jwt: get('JWT_SECRET'), container };
  for (const [k, v] of Object.entries(local)) if (!v) throw new Error(`supabase status gave no ${k}`);
  return local;
}

export function need(bin: string, args: string[]) {
  try { execFileSync(bin, args, { stdio: 'ignore' }); } catch { throw new Error(`${bin} is needed and was not found on PATH`); }
}

export async function buildApp(local: Local) {
  fs.rmSync(APP, { recursive: true, force: true });
  fs.mkdirSync(path.join(APP, 'env'), { recursive: true });
  console.log('building the app for the local database...');
  execSync('npx vite build --config scripts/videos/vite.videos.config.ts --logLevel warn', {
    cwd: ROOT, stdio: 'inherit',
    env: bareEnv({ NODE_ENV: 'production', VITE_SUPABASE_URL: local.url, VITE_SUPABASE_ANON_KEY: local.anon }),
  });
  await bundleServer(ROOT, path.join(APP, 'server.cjs'));
}

async function answers(url: string): Promise<boolean> {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(2_000) }); return r.status < 500; } catch { return false; }
}

export async function startApp(local: Local): Promise<ChildProcess> {
  if (await portTaken(PORT)) throw new Error(`port ${PORT} is taken by another program: the videos must film their own local build there; free it, or change VIDEOS_PORT in scripts/videos/app.ts`);
  if (!fs.existsSync(path.join(APP, 'dist', 'index.html'))) throw new Error('no earlier build of the app: run without --no-build');
  const log = fs.openSync(path.join(APP, 'server.log'), 'w');
  // cwd APP: the server reads ./dist, and there is no .env.local there for it to load.
  const app = spawn(process.execPath, ['server.cjs'], {
    cwd: APP, stdio: ['ignore', log, log],
    env: bareEnv({ VIDEOS_PORT: String(PORT), NODE_ENV: 'production', VITE_SUPABASE_URL: local.url, VITE_SUPABASE_ANON_KEY: local.anon, SUPABASE_SERVICE_ROLE_KEY: local.service, SUPABASE_JWT_SECRET: local.jwt }),
  });
  for (let i = 0; i < 120; i++) {
    if (app.exitCode !== null) break;
    if (await answers(SEEN_URL)) return app;
    await new Promise((r) => setTimeout(r, 500));
  }
  app.kill();
  throw new Error(`the app did not start: see ${path.join(APP, 'server.log')}`);
}
