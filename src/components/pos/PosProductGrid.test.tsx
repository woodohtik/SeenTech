// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import PosProductGrid from './PosProductGrid';

afterEach(cleanup);

// seen-live-audit-round3-2026-12-03-task.md T3: at 390 the product cards were
// about 80px wide and gathered at one side of the grid with the rest empty
// (auto-fill keeps empty tracks when there are few products). Below a main
// width of 480 the grid is two full-width columns; wider, it fits as many
// 88px columns as there is room for.
describe('the till product grid', () => {
  it('two columns on a phone, auto-fill from 480', () => {
    const t = ((k: string) => k) as never;
    const { container } = render(
      <PosProductGrid ordersModuleOn={false} setIsCustomOrderModalOpen={() => {}} tv={(k) => k} filteredInventory={[]}
        handleProductTileClick={() => {}} i18n={{ language: 'ar' } as never} itemVariants={{}} t={t} getItemDisplayStock={() => 0} />,
    );
    const grid = container.firstElementChild as HTMLElement;
    expect(grid.className).toContain('grid-cols-2');
    expect(grid.className).toContain('main-480:[grid-template-columns:repeat(auto-fill,minmax(88px,1fr))]');
    expect(grid.getAttribute('style') || '').not.toContain('grid-template-columns');
  });
});
