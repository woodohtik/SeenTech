// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PosGridToolbar from './PosGridToolbar';
import { DEFAULT_POS_GRID_PREFS } from './posGridPrefs';

// seen-pos-product-grid-task.md, phase 2: «الترتيب», «صغير / عادي» and the grid / list buttons.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
afterEach(cleanup);

describe('PosGridToolbar', () => {
  it('the order: a menu of four, the chosen one checked', () => {
    const onChange = vi.fn();
    render(<PosGridToolbar prefs={DEFAULT_POS_GRID_PREFS} onChange={onChange} />);
    const button = screen.getByRole('button', { name: /pos\.sort\.label/ });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    const options = screen.getAllByRole('menuitemradio');
    expect(options.map((o) => o.textContent)).toEqual(['pos.sort.top', 'pos.sort.name', 'pos.sort.newest', 'pos.sort.price']);
    expect(options[0].getAttribute('aria-checked')).toBe('true');
    fireEvent.click(options[3]);
    expect(onChange).toHaveBeenCalledWith({ sort: 'price' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('Escape closes the menu', () => {
    render(<PosGridToolbar prefs={DEFAULT_POS_GRID_PREFS} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /pos\.sort\.label/ }));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('the size, in the grid only', () => {
    const onChange = vi.fn();
    const { rerender } = render(<PosGridToolbar prefs={DEFAULT_POS_GRID_PREFS} onChange={onChange} />);
    const small = screen.getByRole('button', { name: 'pos.tile_size.small' });
    expect(screen.getByRole('button', { name: 'pos.tile_size.normal' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(small);
    expect(onChange).toHaveBeenCalledWith({ size: 'small' });
    rerender(<PosGridToolbar prefs={{ ...DEFAULT_POS_GRID_PREFS, view: 'list' }} onChange={onChange} />);
    expect(screen.queryByRole('button', { name: 'pos.tile_size.small' })).toBeNull();
  });

  it('grid or list', () => {
    const onChange = vi.fn();
    render(<PosGridToolbar prefs={DEFAULT_POS_GRID_PREFS} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'pos.grid_view' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'pos.list_view' }));
    expect(onChange).toHaveBeenCalledWith({ view: 'list' });
  });
});
