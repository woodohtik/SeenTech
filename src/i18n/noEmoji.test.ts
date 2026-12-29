import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// seen-own-icons-task.md: no emoji in the app's words -- a rocket, a party popper or a fire is what every
// generated app says. A tick (✓) and an arrow (➜, ↙) are type, not pictures, and stay.
const PICTURE = /(?![\u2190-\u21FF])\p{Extended_Pictographic}/u;

describe('the language files hold no emoji', () => {
  for (const lang of ['ar', 'en', 'ur']) {
    it(lang, () => {
      const lines = readFileSync(join(__dirname, 'locales', `${lang}.json`), 'utf8').split('\n');
      const found = lines.flatMap((line, i) => (PICTURE.test(line) ? [`${i + 1}: ${line.trim()}`] : []));
      expect(found).toEqual([]);
    });
  }
});
