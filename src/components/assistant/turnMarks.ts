// seen-assistant-speed-task.md, phase 0: how long one assistant turn takes in
// the browser, from pressing send. Browser performance entries only
// (performance.getEntriesByType('measure')); nothing is sent anywhere.
//
//   seen-assistant:first_text  the first words of the reply arrived
//   seen-assistant:first_card  the first data card arrived
//   seen-assistant:done        the reply ended (detail.server: the server's timings)

export const TURN_MARK_PREFIX = 'seen-assistant:';

let turnCount = 0;

export interface TurnMarks {
  firstText(): void;
  firstCard(): void;
  done(serverTimings?: unknown): void;
}

export function startTurnMarks(): TurnMarks {
  const start = `${TURN_MARK_PREFIX}start#${++turnCount}`;
  const seen = new Set<string>();
  const safe = (fn: () => void) => { try { fn(); } catch { /* no performance marks here */ } };
  safe(() => performance.mark(start));

  const measureOnce = (name: string, detail?: unknown) => {
    if (seen.has(name)) return;
    seen.add(name);
    safe(() => performance.measure(`${TURN_MARK_PREFIX}${name}`, { start, ...(detail === undefined ? {} : { detail }) }));
  };

  return {
    firstText: () => measureOnce('first_text'),
    firstCard: () => measureOnce('first_card'),
    done: (serverTimings) => {
      measureOnce('done', serverTimings === undefined ? undefined : { server: serverTimings });
      safe(() => performance.clearMarks(start));
    },
  };
}
