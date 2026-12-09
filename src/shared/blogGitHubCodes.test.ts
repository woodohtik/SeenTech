import { describe, expect, it } from 'vitest';
import { BLOG_GH_MESSAGE, isBlogGitHubCode, tokenExpiryStage } from './blogGitHubCodes';

// seen-blog-github-token-task.md, phases 1 and 2: what the blog screen says when GitHub refuses it,
// and how near the key's end is.
describe('the codes the blog screen shows', () => {
  it('each code has its Arabic message, and the key one says where to fix it', () => {
    expect(BLOG_GH_MESSAGE['BLOG-GH-AUTH']).toBe('ربط المدونة مع GitHub متوقف: مفتاح الوصول انتهى أو انسحب. حدّث BLOG_GITHUB_TOKEN في Vercel ثم أعد النشر.');
    expect(BLOG_GH_MESSAGE['BLOG-GH-RATE']).toBe('GitHub طلب نوقف شوي. جرّب بعد دقايق.');
    expect(BLOG_GH_MESSAGE['BLOG-GH-DOWN']).toBe('ما قدرنا نوصل لـ GitHub. جرّب بعد شوي.');
    for (const message of Object.values(BLOG_GH_MESSAGE)) expect(message).toMatch(/[؀-ۿ]/);
  });

  it('knows its own codes and nothing else', () => {
    expect(isBlogGitHubCode('BLOG-GH-AUTH')).toBe(true);
    expect(isBlogGitHubCode('BLOG-GH-CONFLICT')).toBe(true);
    expect(isBlogGitHubCode('SRV-01')).toBe(false);
    expect(isBlogGitHubCode(undefined)).toBe(false);
  });
});

describe('how near the key\'s end is', () => {
  const now = new Date('2026-12-09T12:00:00Z');
  const inDays = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString();

  it('nothing to say when the end is not known', () => {
    expect(tokenExpiryStage(null, now)).toBeNull();
    expect(tokenExpiryStage('not a date', now)).toBeNull();
  });

  it('plain until 14 days, yellow from 14, red from 3, and over when it has passed', () => {
    expect(tokenExpiryStage(inDays(30), now)).toBe('ok');
    expect(tokenExpiryStage(inDays(14.5), now)).toBe('ok');
    expect(tokenExpiryStage(inDays(14), now)).toBe('soon');
    expect(tokenExpiryStage(inDays(4), now)).toBe('soon');
    expect(tokenExpiryStage(inDays(3), now)).toBe('urgent');
    expect(tokenExpiryStage(inDays(0.1), now)).toBe('urgent');
    expect(tokenExpiryStage(inDays(-1), now)).toBe('expired');
  });
});
