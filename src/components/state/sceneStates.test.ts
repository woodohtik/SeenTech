import { expect, it } from 'vitest';
import { SCENE_STATES, type SceneName } from './sceneStates';

// seen-state-screens-task.md: each state of the scene, by the values of the mockup's `go`.
const row = (k: SceneName) => {
  const s = SCENE_STATES[k];
  return [s.time, s.neon, s.tube, s.lights, s.lock, s.door.map((d) => d.to)];
};

it('the time, the sign, the lights, the lock and the door of every state', () => {
  expect(Object.fromEntries((Object.keys(SCENE_STATES) as SceneName[]).map((k) => [k, row(k)]))).toEqual({
    locked: [0, 'live', 'solid', 'off', 'shut', [0]],
    staff: [0, 'live', 'solid', 'off', 'shut', [0]],
    checking: [0, 'on', 'chase', 'off', 'falls', [0.14]],
    paid: [1, 'boot', 'solid', 'flicker', 'falls', [1]],
    not_done: [0.5, 'on', 'solid', 'off', 'none', [0.2, 0.12, 0.24, 0]],
    held: [0.5, 'on', 'solid', 'flicker', 'none', [0.45]],
    refunded: [1, 'on', 'solid', 'off', 'none', [0]],
    account: [1, 'blank', 'solid', 'off', 'none', [0]],
    updating: [0.5, 'boot', 'chase', 'on', 'none', [0.36]],
    offline: [0, 'dead', 'dead', 'flicker', 'none', [1]],
    error: [0.5, 'boot', 'dead', 'off', 'none', [0.3]],
  });
});

it('the payment moment: the door opens fully in 2.3 seconds, and only the error tilts the sign', () => {
  expect(SCENE_STATES.paid.door[0].ms).toBe(2300);
  expect((Object.keys(SCENE_STATES) as SceneName[]).filter((k) => SCENE_STATES[k].tilt)).toEqual(['error']);
});
