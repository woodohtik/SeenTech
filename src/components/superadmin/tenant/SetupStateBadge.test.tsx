// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
afterEach(cleanup);

const rows: Record<string, { onboarding_step: number } | null> = {};
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../../lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (_c: string, id: string) => ({
          order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: rows[id] ?? null, error: null }) }) }),
        }),
      }),
    }),
  },
}));

import SetupStateBadge from './SetupStateBadge';

function show(id: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><SetupStateBadge tenantId={id} /></QueryClientProvider>);
}

describe('SetupStateBadge (seen-trial-skip-setup-task.md, question 11)', () => {
  it('step below 4: «التهيئة: ناقصة»', async () => {
    rows.a = { onboarding_step: 1 };
    show('a');
    expect(await screen.findByText('saas.tenant_page.setup_incomplete')).toBeTruthy();
  });

  it('step 4: «التهيئة: مكتملة»', async () => {
    rows.b = { onboarding_step: 4 };
    show('b');
    expect(await screen.findByText('saas.tenant_page.setup_complete')).toBeTruthy();
  });

  it('no request row (an old shop, or not allowed to read it): nothing', async () => {
    const { container } = show('c');
    await new Promise((r) => setTimeout(r, 20));
    expect(container.textContent).toBe('');
  });
});
