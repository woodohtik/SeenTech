/**
 * The server the customer videos film (seen-customer-videos-task.md): server.ts as it is,
 * bundled as scripts/build-server.ts bundles it, with one change made in the bundle only.
 * server.ts listens on 3000, and on a machine where 3000 is someone else's (a VPN's
 * service holds 127.0.0.1:3000 on the founder's), the videos' server takes VIDEOS_PORT.
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { build } from 'esbuild';

export const VIDEOS_PORT = 3077;
const LISTEN = 'const PORT = 3000;';

/** server.ts with its port from VIDEOS_PORT; refuses if the line it changes is not there once. */
export function withVideosPort(source: string): string {
  const n = source.split(LISTEN).length - 1;
  if (n !== 1) throw new Error(`server.ts has ${n} \`${LISTEN}\` lines, not one: scripts/videos/app.ts must follow it`);
  return source.replace(LISTEN, 'const PORT = Number(process.env.VIDEOS_PORT) || 3000;');
}

export async function bundleServer(root: string, outfile: string): Promise<void> {
  const entry = path.join(root, 'server.ts');
  await build({
    entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', packages: 'external', outfile, logLevel: 'warning',
    plugins: [{
      name: 'videos-port',
      setup(b) {
        b.onLoad({ filter: /[\\/]server\.ts$/ }, (args) => (path.resolve(args.path) === path.resolve(entry)
          ? { contents: withVideosPort(fs.readFileSync(entry, 'utf8')), loader: 'ts', resolveDir: root }
          : undefined));
      },
    }],
  });
}

/** Something already takes connections on 127.0.0.1:port. */
export function portTaken(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port });
    s.setTimeout(1_500);
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('timeout', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
  });
}
