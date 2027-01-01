import { SCENE_STATES, type DoorMove, type Ease, type SceneName, type SceneState, type SceneTime } from '../sceneStates';
import { DOOR, INK } from './draw';

const EASE: Record<Ease, (t: number) => number> = {
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  bounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};
const PLAQUE = { bad: '#CE0500', ok: '#017A50', wait: '#744E00', ink: INK };

/**
 * Moves the drawing from one state to the next (seen-state-screens-task.md): the mockup's `go` and its helpers, over
 * the parts marked data-s. React draws them once and never changes them again; only this does. Nothing here is waited
 * for by the words or the buttons. `calm` (prefers-reduced-motion): straight to the end, with no motion.
 */
export class SceneMotion {
  private at = 0;
  private frame = 0;
  private run = 0;
  private state: SceneName | null = null;
  private time: SceneTime = 0;
  private lockGone = false;
  private timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(private readonly root: SVGSVGElement, private readonly calm: boolean) {}

  destroy() {
    this.run++;
    cancelAnimationFrame(this.frame);
    this.timers.forEach(clearTimeout);
  }

  private part = <T extends SVGElement = SVGElement>(name: string) => this.root.querySelector<T>(`[data-s="${name}"]`)!;
  private shades = (cls: string, v: number) => this.root.querySelectorAll<SVGElement>(`.${cls}`).forEach((e) => { e.style.opacity = String(v); });
  private wait = (ms: number) => new Promise<void>((done) => {
    if (this.calm) return done();
    const timer = setTimeout(() => { this.timers.delete(timer); done(); }, ms);
    this.timers.add(timer);
  });
  private animate(el: SVGElement, frames: Keyframe[], options: KeyframeAnimationOptions): Animation | null {
    return this.calm || typeof el.animate !== 'function' ? null : el.animate(frames, options);
  }
  private fade(name: string, v: number, ms = 700) {
    const el = this.part(name);
    el.style.transition = `opacity ${this.calm ? 0 : ms}ms ease`;
    el.style.opacity = String(v);
  }

  private setDoor(v: number) {
    this.at = v;
    const up = `translateY(${-v * DOOR}px)`;
    this.part('shut').style.transform = up;
    this.part('leakAt').style.transform = up;
  }
  private roll({ to, ms, ease }: DoorMove): Promise<void> {
    cancelAnimationFrame(this.frame);
    if (this.calm) { this.setDoor(to); return Promise.resolve(); }
    const from = this.at;
    const start = performance.now();
    return new Promise((done) => {
      const step = (now: number) => {
        const p = Math.min(1, Math.max(0, now - start) / ms);
        const shake = ease === 'inOut' && Math.abs(to - from) > 0.2 ? Math.sin(now / 17) * 0.0022 * (1 - p) : 0;
        this.setDoor(from + (to - from) * EASE[ease](p) + shake);
        if (p < 1) this.frame = requestAnimationFrame(step); else done();
      };
      this.frame = requestAnimationFrame(step);
    });
  }

  private sky(t: SceneTime) {
    this.time = t;
    this.root.dataset.day = String(t);
    const night = 1 - t;
    const set = (name: string, v: number) => { this.part(name).style.opacity = String(v); };
    set('sunset', t === 0.5 ? 1 : 0);
    set('day', t === 1 ? 1 : 0);
    set('stars', t === 0 ? 1 : t === 0.5 ? 0.12 : 0);
    set('clouds', t === 1 ? 1 : t === 0.5 ? 0.35 : 0);
    this.shades('n5', night * 0.5);
    this.shades('n6', night * 0.6);
    this.shades('n7', night * 0.68);
    for (const light of ['lampLight', 'sweep']) set(light, t === 0 ? 1 : t === 0.5 ? 0.45 : 0);
    set('car', t === 0 ? 1 : 0);
    set('blueOn', t === 0 ? 1 : 0.25);
    const sun = this.part('sun');
    sun.style.transition = this.calm ? 'none' : 'transform 2.6s cubic-bezier(.2,.7,.2,1), opacity 1.6s';
    sun.style.transform = `translateY(${t === 1 ? 0 : t === 0.5 ? 330 : 620}px)`;
    sun.style.opacity = t === 0 ? '0' : '1';
  }

  private lights(how: SceneState['lights']) {
    const lights = this.part('lights');
    const dark = this.part('dark');
    if (how === 'off') {
      dark.style.opacity = '.93';
      lights.style.opacity = '0';
      this.fade('motes', 0);
      this.fade('spill', 0);
      return;
    }
    dark.style.transition = this.calm ? '' : 'opacity 1s';
    dark.style.opacity = '0';
    lights.style.opacity = this.time === 1 ? '.5' : '1';
    if (how === 'flicker') this.animate(lights, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 0.1, offset: 0.18 }, { opacity: 0.9, offset: 0.34 }, { opacity: 0.25, offset: 0.42 }, { opacity: 1 }], { duration: 900 });
    this.fade('motes', 1, 1500);
    this.fade('spill', this.time === 1 ? 0.35 : 0.9, 1200);
  }

  private write(words: string, color: string) {
    const text = this.part<SVGTextElement>('plaqueText');
    text.textContent = words;
    text.setAttribute('fill', color);
    this.part('plaqueFrame').setAttribute('stroke', color);
    const width = Math.max(150, (typeof text.getComputedTextLength === 'function' ? text.getComputedTextLength() : 0) + 54);
    for (const [name, less, shift] of [['plaqueBoard', 0, 0], ['plaqueShadow', 4, 4], ['plaqueFrame', 12, 0]] as const) {
      this.part(name).setAttribute('width', String(width - less));
      this.part(name).setAttribute('x', String(560 - (width - less) / 2 + shift));
    }
  }
  /** The plaque turns, and its words change while it is edge-on. */
  private turn(words: string, color: string) {
    const flip = this.part('flip');
    const closing = this.animate(flip, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: 210, easing: 'ease-in' });
    if (!closing) return this.write(words, color);
    closing.onfinish = () => {
      this.write(words, color);
      this.animate(flip, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1.06)', offset: 0.7 }, { transform: 'scaleX(1)' }], { duration: 380, easing: 'ease-out' });
    };
  }

  private neon(how: SceneState['neon'], tube: SceneState['tube']) {
    this.part('neon').setAttribute('class', `neon ${how}`);
    this.part('tube').setAttribute('class', `tube ${tube}`);
    const named = how === 'blank' ? 'none' : '';
    this.part('neon').style.display = named;
    this.part('neonOff').style.display = named;
    this.part('blank').style.opacity = how === 'blank' ? '1' : '0';
  }

  private lock(how: SceneState['lock']) {
    const lock = this.part('lock');
    const shackle = this.part('shackle');
    // It falls once: «checking» then «paid» is one fall, not two.
    if (how === 'falls' && this.lockGone) return;
    for (const el of [lock, shackle]) if (typeof el.getAnimations === 'function') el.getAnimations().forEach((a) => a.cancel());
    this.lockGone = how !== 'shut';
    if (how === 'shut') { lock.style.opacity = '1'; return; }
    const fall = how === 'falls' && this.animate(shackle, [{ transform: 'translateY(0)' }, { transform: 'translateY(-11px)' }], { duration: 220, easing: 'cubic-bezier(.2,1.6,.4,1)', fill: 'forwards' });
    if (!fall) { lock.style.opacity = '0'; return; }
    this.animate(lock, [
      { transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: 'translate(6px,-12px) rotate(6deg)', opacity: 1, offset: 0.3 },
      { transform: 'translate(40px,52px) rotate(74deg)', opacity: 1, offset: 0.72 }, { transform: 'translate(48px,46px) rotate(66deg)', opacity: 1, offset: 0.82 },
      { transform: 'translate(52px,52px) rotate(74deg)', opacity: 0 },
    ], { duration: 1100, delay: 200, easing: 'ease-in', fill: 'forwards' });
  }

  /** The first state on a page is there at once: no day breaking over a page that was never at night. */
  private settle(s: SceneState, name: SceneName) {
    this.root.classList.add('is-still');
    this.sky(name === 'paid' ? 0 : s.time);
    this.part('sun').style.transition = 'none';
    this.part('lock').style.opacity = s.lock === 'none' ? '0' : '1';
    this.lockGone = s.lock === 'none';
    this.setDoor(0);
    this.root.getBoundingClientRect();
    this.root.classList.remove('is-still');
  }

  /** The words of the state on show, in another language. */
  rewrite(words: string) {
    if (this.state) this.write(words, PLAQUE[SCENE_STATES[this.state].plaque]);
  }

  async play(name: SceneName, words: string): Promise<void> {
    const run = ++this.run;
    const left = () => run !== this.run;
    const from = this.state;
    const s = SCENE_STATES[name];
    const color = PLAQUE[s.plaque];
    if (!from) this.settle(s, name);
    this.state = name;
    this.part('sign').setAttribute('class', `sign${s.tilt ? ' tilt' : ''}`);
    this.part('sparks').setAttribute('class', s.tilt ? 'sparks' : '');
    this.part('leak').setAttribute('class', '');
    this.fade('leak', 0);

    if (name === 'paid') {
      // The moment the shop opens: the lock off, then the lights, the plaque and the door, and the day breaks behind.
      this.neon('boot', s.tube);
      this.lock('falls');
      await this.wait(from === 'checking' ? 150 : 900);
      if (left()) return;
      this.lights('flicker');
      this.turn(words, color);
      const opening = this.roll(s.door[0]);
      await this.wait(650);
      if (left()) return;
      this.sky(1);
      this.lights('on');
      await opening;
      if (!left()) this.neon('on', s.tube);
      return;
    }

    this.sky(s.time);
    this.neon(s.neon, s.tube);
    if (from) this.turn(words, color); else this.write(words, color);
    if (s.lock === 'shut') {
      if (this.at > 0.02) await this.roll(s.door[0]);
      if (left()) return;
      this.lights(s.lights);
      this.lock('shut');
      return;
    }
    this.lock(s.lock);
    this.lights(s.lights);
    if (name === 'checking') {
      await this.wait(350);
      if (left()) return;
      this.fade('spill', 0.55, 900);
      this.part('leak').setAttribute('class', 'breathe');
      this.part('leak').style.opacity = '';
    }
    for (const step of s.door) {
      await this.roll(step);
      if (left()) return;
    }
  }

  /** The pointer on the pay button: the door lifts a little, with the light under it. */
  peek(on: boolean) {
    if (this.state !== 'locked') return;
    this.fade('leak', on ? 1 : 0, on ? 300 : 400);
    void this.roll(on ? { to: 0.055, ms: 420, ease: 'out' } : { to: 0, ms: 520, ease: 'bounce' });
  }
}
