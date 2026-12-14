import { describe, expect, it } from 'vitest';
import { assertLocalUrl, isLocalUrl } from './local';
import { OF, SCENARIOS, scenarioByNo, videoName } from './scenarios';

// seen-customer-videos-task.md, phase 3: the rules of the videos' words, held here so a
// changed caption cannot break them unseen.

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
/** Other systems' names (the content rules: no other system is named). */
const OTHER_SYSTEMS = /foodics|فودكس|فوديكس|daftra|دفترة|qoyod|zoho|زوهو|odoo|أودو|wafeq|rewaa|رواء/i;

describe('the eight videos', () => {
  it('are numbered 1 to 8, each with its own file name', () => {
    expect(SCENARIOS.map((s) => s.no)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(SCENARIOS.every((s) => s.of === OF)).toBe(true);
    const names = SCENARIOS.map(videoName);
    expect(new Set(names).size).toBe(8);
    for (const n of names) expect(n).toMatch(/^seen-0[1-8]-[a-z]+(-[a-z]+)*$/);
    expect(videoName(scenarioByNo(5))).toBe('seen-05-first-order');
  });

  it('each leads to the next by its title, and the last ends the series', () => {
    for (const s of SCENARIOS.slice(0, -1)) expect(s.next, `video ${s.no}`).toBe(scenarioByNo(s.no + 1).title);
    expect(scenarioByNo(8).next).toBe('سين معك من أول طلب');
  });

  it('has 4 to 6 steps, each caption 9 words at most', () => {
    for (const s of SCENARIOS) {
      expect(s.caps.length, `video ${s.no}`).toBeGreaterThanOrEqual(4);
      expect(s.caps.length, `video ${s.no}`).toBeLessThanOrEqual(6);
      for (const c of s.caps) expect(words(c), `«${c}»`).toBeLessThanOrEqual(9);
    }
  });

  it('never says «معتمد», never names another system, and ZATCA only as «مربوط مع زاتكا ومجرب»', () => {
    for (const s of SCENARIOS) {
      for (const text of [s.title, s.next, ...s.caps]) {
        expect(text).not.toMatch(/معتمد/);
        expect(text).not.toMatch(OTHER_SYSTEMS);
        if (/زاتكا|ZATCA/i.test(text)) expect(text).toMatch(/مربوط مع زاتكا ومجرب/);
      }
    }
  });

  it('shows every caption once, in order', () => {
    for (const s of SCENARIOS) {
      const source = s.run.toString();
      const shown = [...source.matchAll(/h\.cap\((\d+)\)/g)].map((m) => Number(m[1]));
      expect(shown, `video ${s.no}`).toEqual(s.caps.map((_, i) => i));
    }
  });

  it('drops a step only where the founder allowed it: the assistant, the last step of video 8', () => {
    for (const s of SCENARIOS) expect(s.optionalCaps ?? [], `video ${s.no}`).toEqual(s.no === 8 ? [4] : []);
  });

  it('opens the real WhatsApp nowhere: video 6 answers its question with «لاحقاً»', () => {
    const six = scenarioByNo(6).run.toString();
    expect(six).toMatch(/["']لاحقاً["']/);
    for (const s of SCENARIOS) expect(s.run.toString()).not.toMatch(/wa\.me|whatsapp\.com|api\.whatsapp/i);
  });
});

describe('local only', () => {
  it('takes localhost and 127.0.0.1 only', () => {
    for (const ok of ['http://localhost:3000', 'http://127.0.0.1:54321', 'http://localhost', 'http://127.0.0.1:54321/']) expect(isLocalUrl(ok), ok).toBe(true);
    for (const no of ['https://staging.seentech.io', 'https://seentech.io', 'https://yodvqhdjzjyhvrlhguzf.supabase.co',
      'http://localhost.evil.com', 'http://127.0.0.1.evil.com', '', undefined, null]) expect(isLocalUrl(no as string), String(no)).toBe(false);
  });

  it('refuses anything else by name', () => {
    expect(assertLocalUrl('http://127.0.0.1:54321/', 'VITE_SUPABASE_URL')).toBe('http://127.0.0.1:54321');
    expect(() => assertLocalUrl('https://bvvhxjrlwphvrmneieuk.supabase.co', 'VITE_SUPABASE_URL')).toThrow(/must be local/);
  });
});
