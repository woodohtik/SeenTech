// seen-assistant-speed-task.md, phase 5 item 1: a reply arrives in many small
// network chunks; the screen is updated at most once per frame for them.
// request(): update at the next frame (once, however often it is asked).
// flush(): update now, and drop the waiting frame. cancel(): drop it.

export interface FrameBatch {
  request(): void;
  flush(): void;
  cancel(): void;
}

export function createFrameBatch(
  update: () => void,
  schedule: (cb: () => void) => number = (cb) => requestAnimationFrame(cb),
  unschedule: (id: number) => void = (id) => cancelAnimationFrame(id),
): FrameBatch {
  let waiting: number | null = null;
  const cancel = () => {
    if (waiting !== null) unschedule(waiting);
    waiting = null;
  };
  return {
    request() {
      if (waiting !== null) return;
      waiting = schedule(() => { waiting = null; update(); });
    },
    flush() { cancel(); update(); },
    cancel,
  };
}
