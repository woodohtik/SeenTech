import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { withVideosPort } from './app';

// seen-customer-videos-task.md: the videos' server is server.ts itself, on its own port.

describe('the videos server', () => {
  it('changes only the port line of the real server.ts', () => {
    const source = fs.readFileSync(path.resolve(__dirname, '..', '..', 'server.ts'), 'utf8');
    const changed = withVideosPort(source);
    expect(changed).toContain('const PORT = Number(process.env.VIDEOS_PORT) || 3000;');
    expect(changed.length - source.length).toBe('Number(process.env.VIDEOS_PORT) || '.length);
  });

  it('refuses a server.ts whose port line moved', () => {
    expect(() => withVideosPort('app.listen(3000)')).toThrow(/0 `const PORT = 3000;` lines/);
  });
});
