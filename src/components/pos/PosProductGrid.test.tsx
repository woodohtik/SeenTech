// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PosProductGrid from './PosProductGrid';
import type { InventoryItem } from '../../types';

// seen-pos-product-grid-task.md, phase 1: tiles of at least 164px (128px «صغير»), «تفصيل جديد» first.
// Kept from seen-live-audit-round3-2026-12-03-task.md T3: at 390 the cards gathered at one side with
// the rest empty (auto-fill keeps empty tracks when there are few products), so below a main width of
// 480 the grid is two full-width columns, and auto-fill only from 480 -- now of --tile, not 88px.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
afterEach(cleanup);

const items = [{ id: 'a', name: 'ثوب', category: 'ready_made', unit: 'piece', baseUnit: 'piece', conversionRate: 1, minThreshold: 0, pricePerUnit: 10 }] as InventoryItem[];
const grid = (size: 'normal' | 'small', ordersModuleOn = true) => render(
  <PosProductGrid ordersModuleOn={ordersModuleOn} onNewOrder={vi.fn()} tv={(k) => k} filteredInventory={items}
    handleProductTileClick={vi.fn()} itemVariants={{}} getItemDisplayStock={() => 3} size={size} />,
);

describe('PosProductGrid', () => {
  it('«تفصيل جديد» first, then the products', () => {
    const { container } = grid('normal');
    const tiles = container.querySelectorAll(':scope > div > button');
    expect(tiles[0].getAttribute('data-new-order')).not.toBeNull();
    expect(tiles[0].className).toContain('border-dashed');
    expect(tiles[1].textContent).toContain('ثوب');
  });

  it('the columns follow the tile size', () => {
    const normal = grid('normal').container.firstElementChild as HTMLElement;
    expect(normal.style.getPropertyValue('--tile')).toBe('164px');
    expect(normal.className).toContain('minmax(var(--tile),1fr)');
    expect(normal.className).toContain('grid-cols-2');
    expect(normal.className).toContain('auto-rows-fr');
    expect(normal.className).toContain('main-480:[grid-template-columns:repeat(auto-fill,minmax(var(--tile),1fr))]');
    expect(normal.getAttribute('style') || '').not.toContain('grid-template-columns');
    cleanup();
    expect((grid('small').container.firstElementChild as HTMLElement).style.getPropertyValue('--tile')).toBe('128px');
  });

  it('no «تفصيل جديد» without the orders module', () => {
    const { container } = grid('normal', false);
    expect(container.querySelector('[data-new-order]')).toBeNull();
  });
});
