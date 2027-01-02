/**
 * What the shopfront shows in every state (seen-state-screens-task.md): the values of the mockup's `go`.
 * The motion between them is scene/sceneMotion.ts.
 */
export type SceneName = 'locked' | 'staff' | 'checking' | 'paid' | 'not_done' | 'held' | 'refunded' | 'account' | 'updating' | 'offline' | 'error';
/** Night, sunset, day. */
export type SceneTime = 0 | 0.5 | 1;
export type Ease = 'inOut' | 'out' | 'bounce';
/** The door to `to` (0 closed, 1 open) in `ms`. */
export type DoorMove = { to: number; ms: number; ease: Ease };

export type SceneState = {
  time: SceneTime;
  /** The name on the sign: flickering now and then, steady, starting, off, or no name at all. */
  neon: 'live' | 'on' | 'boot' | 'dead' | 'blank';
  /** The light round the sign. */
  tube: 'solid' | 'chase' | 'dead';
  lights: 'off' | 'on' | 'flicker';
  lock: 'shut' | 'falls' | 'none';
  door: DoorMove[];
  plaque: 'bad' | 'ok' | 'wait' | 'ink';
  /** One end of the sign has come loose, with sparks. */
  tilt?: boolean;
};

const move = (to: number, ms: number, ease: Ease = 'inOut'): DoorMove => ({ to, ms, ease });
const LOCKED: SceneState = { time: 0, neon: 'live', tube: 'solid', lights: 'off', lock: 'shut', door: [move(0, 1300, 'bounce')], plaque: 'bad' };

export const SCENE_STATES: Record<SceneName, SceneState> = {
  locked: LOCKED,
  staff: LOCKED,
  checking: { time: 0, neon: 'on', tube: 'chase', lights: 'off', lock: 'falls', door: [move(0.14, 900)], plaque: 'ink' },
  paid: { time: 1, neon: 'boot', tube: 'solid', lights: 'flicker', lock: 'falls', door: [move(1, 2300)], plaque: 'ok' },
  not_done: { time: 0.5, neon: 'on', tube: 'solid', lights: 'off', lock: 'none', door: [move(0.2, 700), move(0.12, 300), move(0.24, 420), move(0, 900, 'bounce')], plaque: 'bad' },
  held: { time: 0.5, neon: 'on', tube: 'solid', lights: 'flicker', lock: 'none', door: [move(0.45, 1500)], plaque: 'wait' },
  refunded: { time: 1, neon: 'on', tube: 'solid', lights: 'off', lock: 'none', door: [move(0, 1200, 'bounce')], plaque: 'ink' },
  account: { time: 1, neon: 'blank', tube: 'solid', lights: 'off', lock: 'none', door: [move(0, 1200, 'bounce')], plaque: 'ink' },
  updating: { time: 0.5, neon: 'boot', tube: 'chase', lights: 'on', lock: 'none', door: [move(0.36, 1300)], plaque: 'ink' },
  offline: { time: 0, neon: 'dead', tube: 'dead', lights: 'flicker', lock: 'none', door: [move(1, 1600)], plaque: 'ink' },
  error: { time: 0.5, neon: 'boot', tube: 'dead', lights: 'off', lock: 'none', door: [move(0.3, 900)], plaque: 'ink', tilt: true },
};
