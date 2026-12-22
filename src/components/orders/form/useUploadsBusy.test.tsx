// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useUploadsBusy } from './useUploadsBusy';

// seen-order-inline-customer-task.md, item 3: the order's photos and a piece's additions' photos upload apart; the order
// waits while either is still uploading.
describe('useUploadsBusy', () => {
  it('busy while any one is, each reporting on its own', () => {
    const { result } = renderHook(() => useUploadsBusy());
    act(() => result.current.report('notes')(true));
    act(() => result.current.report('additions')(false));
    expect(result.current.busy).toBe(true);
    act(() => result.current.report('additions')(true));
    act(() => result.current.report('notes')(false));
    expect(result.current.busy).toBe(true);
    act(() => result.current.report('additions')(false));
    expect(result.current.busy).toBe(false);
  });

  it('a reporter is the same function every time (the photo field reports from an effect)', () => {
    const { result, rerender } = renderHook(() => useUploadsBusy());
    const first = result.current.report('notes');
    rerender();
    expect(result.current.report('notes')).toBe(first);
  });
});
