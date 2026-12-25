// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
import { ProductKindChoice } from './ProductKindChoice';

afterEach(() => cleanup());

// seen-live-audit-round2-2026-12-02-task.md, M2 and M4.
describe('a new product: fabric or piece', () => {
  it('choosing «قطعة» picks the standard ready-made category; «قماش» the fabric one', () => {
    const onChoose = vi.fn();
    render(<ProductKindChoice category="fabric" onChoose={onChoose} />);
    expect(screen.getByRole('radio', { name: 'inventory.product_kind_fabric' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'inventory.product_kind_piece' }));
    expect(onChoose).toHaveBeenCalledWith('ready_made');
  });

  it('the add form shows the choice, and a new product has no minimum stock until the shop sets one', () => {
    const src = readFileSync('src/components/Inventory/AddItemModal.tsx', 'utf8');
    expect(src).toContain('<ProductKindChoice');
    // The empty form moved to the shared save (seen-salem-actions-inventory-task.md, phase 1).
    expect(readFileSync('src/services/inventoryCreate.ts', 'utf8')).toMatch(/minThreshold: 0,/);
  });
});
