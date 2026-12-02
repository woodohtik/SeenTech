// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
import { InventoryEmpty } from './InventoryEmpty';

afterEach(() => cleanup());

// seen-live-audit-round2-2026-12-02-task.md, T8.
describe('an empty inventory', () => {
  it('says so and offers the first product', () => {
    const onAdd = vi.fn();
    render(<InventoryEmpty onAdd={onAdd} />);
    expect(screen.getByText('inventory.empty_title')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'inventory.add_first_product' }));
    expect(onAdd).toHaveBeenCalled();
  });
  it('the inventory page shows it with no items; the point of sale links to the inventory', () => {
    expect(readFileSync('src/components/Inventory/InventoryManager.tsx', 'utf8')).toContain('<InventoryEmpty');
    expect(readFileSync('src/components/POS.tsx', 'utf8')).toMatch(/pos\.no_products_found'\)\}.*to="\/inventory"/);
  });
});

// A4: a refused delete (the product has sales) left the confirmation window open behind the message.
describe('a refused product delete', () => {
  it('closes the confirmation window', () => {
    const src = readFileSync('src/components/Inventory/InventoryManager.tsx', 'utf8');
    const c = src.slice(src.indexOf('const confirmDelete = async'));
    expect(c.slice(c.indexOf('} catch (err'), c.indexOf('} catch (err') + 200)).toContain('setDeleteConfirmId(null)');
  });
});
