// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Button } from './Button';

afterEach(() => cleanup());

// seen-full-live-audit-2026-12-02-task.md, T3: ten button heights on the
// screens (27 to 68). Three: 48 the primary one (as tall as a field), 44 the
// rest, 36 inside a table -- drawn small, pressed as 44.
describe('three button heights', () => {
  const cls = (el: HTMLElement) => el.className.split(/\s+/);

  it('the primary button is 48, as tall as a field', () => {
    render(<Button>حفظ</Button>);
    expect(cls(screen.getByRole('button'))).toContain('h-12');
  });

  it('a secondary or quiet button is 44', () => {
    render(<><Button variant="secondary">رجوع</Button><Button variant="ghost">إلغاء</Button><Button variant="danger">حذف</Button></>);
    const [secondary, ghost, danger] = screen.getAllByRole('button');
    expect(cls(secondary)).toContain('h-11');
    expect(cls(ghost)).toContain('h-11');
    expect(cls(danger)).toContain('h-11');
  });

  it('the small one is 36 to look at and 44 to press', () => {
    render(<Button size="sm">تعديل</Button>);
    const c = cls(screen.getByRole('button'));
    expect(c).toContain('h-9');
    expect(c).toContain('relative');
    expect(c).toContain('after:-inset-y-1');
  });

  it('a page\'s chips and tabs are 44: the customers\' filters and the orders\' tabs', () => {
    const filters = readFileSync('src/components/customers/CustomersFilters.tsx', 'utf8');
    expect(filters).toContain('"flex items-center gap-2 h-11 px-4 rounded-full text-sm font-black');
    expect(filters).toContain('"h-11 px-3 rounded-xl text-sm font-bold border');
  });
});

// seen-auth-page-polish-task.md: the sign-in pages' main button; every other button keeps its look.
describe('the sign-in look (appearance="auth")', () => {
  const cls = (el: HTMLElement) => el.className.split(/\s+/);

  it('48px, Seen\'s gradient, a lift and a shine on hover, smaller when pressed', () => {
    render(<Button appearance="auth">تسجيل الدخول</Button>);
    const c = cls(screen.getByRole('button'));
    expect(c).toContain('h-12');
    expect(c).toContain('bg-gradient-to-b');
    expect(c).toContain('hover:-translate-y-0.5');
    expect(c).toContain('active:scale-[.98]');
    expect(c).toContain('seen-shine');
    expect(c).not.toContain('bg-brand');
  });

  it('the default primary button is as it was', () => {
    render(<Button>حفظ</Button>);
    const c = cls(screen.getByRole('button'));
    expect(c).toContain('bg-brand');
    expect(c).not.toContain('bg-gradient-to-b');
    expect(c).not.toContain('seen-shine');
  });

  it('while loading it keeps its width: the spinner takes the icon\'s place, the words stay one line', () => {
    render(<Button appearance="auth" loading>جاري الدخول…</Button>);
    const b = screen.getByRole('button');
    expect(b.hasAttribute('disabled')).toBe(true);
    expect(b.getAttribute('aria-busy')).toBe('true');
    expect(cls(b)).toContain('whitespace-nowrap');
  });
});
