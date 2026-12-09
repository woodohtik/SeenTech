// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BlogGitHubProblem, LastPublishLine, TokenExpiryLine } from './BlogGitHubNotice';

// seen-blog-github-token-task.md, phase 1 item 4, phase 2 item 2 and phase 3 item 3.
afterEach(() => cleanup());

const now = new Date('2026-12-09T09:00:00Z');
const inDays = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString();

describe('the problem card', () => {
  it('says the reason and the fix, with the code', () => {
    render(<BlogGitHubProblem code="BLOG-GH-AUTH" />);
    const card = screen.getByTestId('blog-github-problem');
    expect(card).toHaveAttribute('role', 'alert');
    expect(card).toHaveTextContent('ربط المدونة مع GitHub متوقف');
    expect(card).toHaveTextContent('رمز الخطأ: BLOG-GH-AUTH');
  });
});

describe('the line of the key\'s end', () => {
  it('plain far from the end, yellow from 14 days, red from 3, and says it is over when it is', () => {
    const { rerender } = render(<TokenExpiryLine expiresAt={inDays(60)} now={now} />);
    const line = () => screen.getByTestId('blog-token-expiry');
    expect(line()).toHaveAttribute('data-stage', 'ok');
    expect(line()).toHaveTextContent(/^مفتاح GitHub ينتهي /);
    rerender(<TokenExpiryLine expiresAt={inDays(10)} now={now} />);
    expect(line()).toHaveAttribute('data-stage', 'soon');
    expect(line().className).toContain('text-warning');
    rerender(<TokenExpiryLine expiresAt={inDays(2)} now={now} />);
    expect(line()).toHaveAttribute('data-stage', 'urgent');
    expect(line().className).toContain('text-danger');
    rerender(<TokenExpiryLine expiresAt={inDays(-1)} now={now} />);
    expect(line()).toHaveTextContent(/^مفتاح GitHub انتهى /);
  });

  it('nothing when the end is not known', () => {
    render(<TokenExpiryLine expiresAt={null} now={now} />);
    expect(screen.queryByTestId('blog-token-expiry')).not.toBeInTheDocument();
  });
});

describe('the last successful publish', () => {
  it('says when, and nothing when there was none', () => {
    const { rerender } = render(<LastPublishLine at="2026-12-09T04:20:00.000Z" />);
    expect(screen.getByText(/^آخر نشر ناجح: /)).toBeInTheDocument();
    rerender(<LastPublishLine at={null} />);
    expect(screen.queryByText(/آخر نشر ناجح/)).not.toBeInTheDocument();
  });
});
