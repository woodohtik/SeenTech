// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PosProductTile from './PosProductTile';
import { stockState } from './posStockState';
import type { InventoryItem } from '../../types';

// seen-pos-product-grid-task.md, phase 1: one tile -- a 4:3 picture with the stock on it,
// the name on two fixed lines, the price below; an item sold out is faded.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'ar' } }) }));
afterEach(cleanup);

const item = (over: Partial<InventoryItem> = {}) => ({
  id: 'i1', name: 'ثوب جاهز أبيض', category: 'ready_made', unit: 'piece', baseUnit: 'piece', conversionRate: 1,
  minThreshold: 5, pricePerUnit: 185, ...over,
}) as InventoryItem;

describe('stockState', () => {
  it('in stock above the item\'s own threshold', () => {
    expect(stockState(item(), 12)).toEqual({ kind: 'in', qty: 12 });
  });
  it('low at or below it', () => {
    expect(stockState(item(), 5)).toEqual({ kind: 'low', qty: 5 });
    expect(stockState(item(), 1)).toEqual({ kind: 'low', qty: 1 });
  });
  it('out at 0 or less', () => {
    expect(stockState(item(), 0)).toEqual({ kind: 'out', qty: 0 });
    expect(stockState(item(), -2)).toEqual({ kind: 'out', qty: -2 });
  });
  it('a service has no stock', () => {
    expect(stockState(item({ is_service: true } as Partial<InventoryItem>), 0)).toEqual({ kind: 'service', qty: 0 });
  });
  it('no threshold: low never shows before out', () => {
    expect(stockState(item({ minThreshold: 0 }), 1)).toEqual({ kind: 'in', qty: 1 });
  });
});

describe('PosProductTile', () => {
  const tile = (over: Partial<InventoryItem> = {}, stock = 12, variants = 0, onClick = vi.fn()) =>
    render(<PosProductTile item={item(over)} stock={stock} variantsCount={variants} onClick={onClick} />);

  it('the stock on the picture, the name, the price, and its accessible name', () => {
    const onClick = vi.fn();
    tile({}, 12, 0, onClick);
    const button = screen.getByRole('button');
    expect(button.getAttribute('aria-label')).toBe('pos.tile_label:{"name":"ثوب جاهز أبيض","price":"185.00","state":"pos.stock_in:{\\"qty\\":\\"12\\"}"}');
    expect(screen.getByText('pos.stock_in:{"qty":"12"}').closest('[data-stock]')?.getAttribute('data-stock')).toBe('in');
    expect(screen.getByText('ثوب جاهز أبيض').className).toContain('line-clamp-2');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalled();
  });

  it('low and out', () => {
    tile({}, 4);
    expect(screen.getByText('pos.stock_low:{"qty":"4"}')).toBeTruthy();
    cleanup();
    tile({}, 0);
    expect(screen.getByText('pos.stock_out')).toBeTruthy();
    expect(screen.getByRole('button').className).toContain('opacity-55');
  });

  it('a service says so', () => {
    tile({ is_service: true } as Partial<InventoryItem>, 0);
    expect(screen.getByText('inventory.service_badge')).toBeTruthy();
    expect(screen.getByRole('button').className).not.toContain('opacity-55');
  });

  it('fabric by the meter in its unit', () => {
    tile({ category: 'fabric', unit: 'meter', baseUnit: 'meter' }, 86);
    expect(screen.getByText(/pos\.stock_in.*86/)).toBeTruthy();
  });

  it('variants: «N سمات» beside the price', () => {
    tile({}, 12, 3);
    expect(screen.getByText(/^3 inventory\.variants\.badge_suffix/)).toBeTruthy();
  });

  it('no picture: the category\'s quiet colour and the icon, no shadow anywhere', () => {
    const { container } = tile();
    expect(container.querySelector('[data-no-image]')).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/shadow/);
  });

  it('small: a shorter picture', () => {
    const { container } = render(<PosProductTile item={item()} stock={12} variantsCount={0} onClick={vi.fn()} size="small" />);
    expect(container.querySelector('[data-tile-picture]')?.className).toContain('aspect-[16/10]');
  });
});
