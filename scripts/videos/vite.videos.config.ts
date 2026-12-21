/**
 * The app as the customer videos film it (seen-customer-videos-task.md): the same build as
 * vite.config.ts, but its env is read from nowhere (envDir: an empty folder), so only the
 * local Supabase address and key given by scripts/videos/build.ts reach the bundle, and
 * it is written to node_modules/.cache/seen-videos-app/dist, not dist/: tsc and eslint read
 * every .js in the repo but never node_modules.
 */
import path from 'node:path';
import { defineConfig, mergeConfig, type UserConfig } from 'vite';
import base from '../../vite.config';

const ROOT = path.resolve(__dirname, '..', '..');

export default defineConfig((env) => {
  const shared = (typeof base === 'function' ? base(env) : base) as UserConfig;
  return mergeConfig(shared, {
    envDir: path.join(ROOT, 'node_modules', '.cache', 'seen-videos-app', 'env'),
    build: { outDir: path.join(ROOT, 'node_modules', '.cache', 'seen-videos-app', 'dist'), emptyOutDir: true },
  });
});
