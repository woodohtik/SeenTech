// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';

vi.mock('../measurements/StyleChoices', () => ({ default: () => null }));
vi.mock('../../lib/orderImages', () => ({
  getOrderImageUrls: async (paths: string[]) => Object.fromEntries(paths.map((p) => [p, `https://x/${p}`])),
  isStoredOrderImagePath: (p: string) => !p.startsWith('http'),
}));

import OrderLineTailoring from './OrderLineTailoring';

const t = ((k: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${k}:${o.count}` : k)) as any;
afterEach(cleanup);

// seen-order-inline-customer-task.md, item 15: the order's details show the additions' photos small, beside them.
describe('OrderLineTailoring', () => {
  it('the additions\' photos, small, each opening in full', async () => {
    const { container } = render(<OrderLineTailoring t={t} item={{ additions: 'جيب', attributes: { additions_images: ['t/o/1.webp', 't/o/2.webp'] } }} />);
    const box = container.querySelector('[data-additions-photos]')!;
    await waitFor(() => expect([...box.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual(['https://x/t/o/1.webp', 'https://x/t/o/2.webp']));
    expect([...box.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['https://x/t/o/1.webp', 'https://x/t/o/2.webp']);
  });

  it('none: nothing more than before', () => {
    const { container } = render(<OrderLineTailoring t={t} item={{ additions: 'جيب' }} />);
    expect(container.querySelector('[data-additions-photos]')).toBeNull();
  });
});
