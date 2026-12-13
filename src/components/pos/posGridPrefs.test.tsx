// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_POS_GRID_PREFS, readPosGridPrefs, usePosGridPrefs } from './posGridPrefs';

// seen-pos-product-grid-task.md, phase 2: the view, the order and the tile size, kept per employee on the device.
beforeEach(() => localStorage.clear());

describe('posGridPrefs', () => {
  it('a grid by best sellers, normal size, the first time', () => {
    expect(readPosGridPrefs('t1', 's1')).toEqual({ view: 'grid', sort: 'top', size: 'normal' });
    expect(DEFAULT_POS_GRID_PREFS).toEqual({ view: 'grid', sort: 'top', size: 'normal' });
  });

  it('kept, and back after a reload', () => {
    const { result } = renderHook(() => usePosGridPrefs('t1', 's1'));
    act(() => result.current[1]({ view: 'list', sort: 'price', size: 'small' }));
    expect(result.current[0]).toEqual({ view: 'list', sort: 'price', size: 'small' });
    const again = renderHook(() => usePosGridPrefs('t1', 's1'));
    expect(again.result.current[0]).toEqual({ view: 'list', sort: 'price', size: 'small' });
  });

  it('each employee their own', () => {
    const { result } = renderHook(() => usePosGridPrefs('t1', 's1'));
    act(() => result.current[1]({ sort: 'name' }));
    expect(readPosGridPrefs('t1', 's2').sort).toBe('top');
    expect(readPosGridPrefs('t1', 's1').sort).toBe('name');
  });

  it('a broken or old value falls back, field by field', () => {
    localStorage.setItem('pos_grid_prefs:t1:s1', '{"view":"tiles","sort":"price"}');
    expect(readPosGridPrefs('t1', 's1')).toEqual({ view: 'grid', sort: 'price', size: 'normal' });
    localStorage.setItem('pos_grid_prefs:t1:s1', '{broken');
    expect(readPosGridPrefs('t1', 's1')).toEqual(DEFAULT_POS_GRID_PREFS);
  });
});
