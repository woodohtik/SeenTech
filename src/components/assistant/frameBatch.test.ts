import { describe, expect, it, vi } from 'vitest';
import { createFrameBatch } from './frameBatch';

// seen-assistant-speed-task.md, phase 5 item 1: the reply on screen is
// updated at most once per frame, not once per network chunk.

function fakeFrames() {
  const queue = new Map<number, () => void>();
  let next = 1;
  return {
    schedule: (cb: () => void) => { const id = next++; queue.set(id, cb); return id; },
    cancel: (id: number) => { queue.delete(id); },
    paint: () => { const cbs = [...queue.values()]; queue.clear(); cbs.forEach((cb) => cb()); },
    pending: () => queue.size,
  };
}

describe('createFrameBatch', () => {
  it('many chunks in one frame: one update', () => {
    const f = fakeFrames();
    const write = vi.fn();
    const batch = createFrameBatch(write, f.schedule, f.cancel);
    batch.request(); batch.request(); batch.request();
    expect(write).not.toHaveBeenCalled();
    expect(f.pending()).toBe(1);
    f.paint();
    expect(write).toHaveBeenCalledTimes(1);
    batch.request(); f.paint();
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('the end of the reply writes at once and drops the waiting frame', () => {
    const f = fakeFrames();
    const write = vi.fn();
    const batch = createFrameBatch(write, f.schedule, f.cancel);
    batch.request();
    batch.flush();
    expect(write).toHaveBeenCalledTimes(1);
    f.paint();
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('cancel: nothing more is written (a new conversation, a stopped reply)', () => {
    const f = fakeFrames();
    const write = vi.fn();
    const batch = createFrameBatch(write, f.schedule, f.cancel);
    batch.request();
    batch.cancel();
    f.paint();
    expect(write).not.toHaveBeenCalled();
  });
});
