// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// seen-full-live-test-2026-12-13-task.md, ت12: «الأقسام» stood still above the sidebar's list while the list scrolled
// up under it, so in «الإعدادات» it sat over the settings items. It is now the list's first line, and scrolls with it.
const tools = vi.hoisted(() => ({ opensOnStart: true }));
vi.mock('./quickTools', () => ({ START_PATH: '/start', useQuickTools: () => tools }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
import { QuickStartLink, QuickStartSectionsLabel } from './QuickStartLink';

afterEach(cleanup);

it('the button no longer carries the caption', () => {
  render(<MemoryRouter><QuickStartLink variant="sidebar" /></MemoryRouter>);
  expect(screen.queryByText('start.sections')).toBeNull();
});

it('the caption is its own line, only beside the button, and not when the sidebar is folded', () => {
  const { rerender } = render(<QuickStartSectionsLabel />);
  expect(screen.getByText('start.sections').className).not.toMatch(/\bsticky\b/);
  rerender(<QuickStartSectionsLabel collapsed />);
  expect(screen.queryByText('start.sections')).toBeNull();
  tools.opensOnStart = false;
  rerender(<QuickStartSectionsLabel />);
  expect(screen.queryByText('start.sections')).toBeNull();
  tools.opensOnStart = true;
});

it('the sidebar puts it inside its scrolling list', () => {
  const src = readFileSync('src/components/Layout.tsx', 'utf8');
  const nav = src.indexOf('<nav className="flex-1 p-4 space-y-2 overflow-y-auto');
  expect(nav).toBeGreaterThan(-1);
  expect(src.indexOf('<QuickStartSectionsLabel')).toBeGreaterThan(nav);
});
