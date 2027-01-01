import React, { memo, useEffect, useLayoutEffect, useRef } from 'react';
import type { SceneName } from '../sceneStates';
import { Buildings } from './Buildings';
import { Defs } from './Defs';
import { Door, Padlock, Plaque } from './Door';
import { Awning, Facade, Ground, LampLight, SignLamps, StreetLamp } from './Front';
import { Inside } from './Inside';
import { plaqueText } from './plaqueText';
import { SceneMotion } from './sceneMotion';
import { Sign } from './Sign';
import { Sky } from './Sky';
import { Car, Cat, Plant, Sweep } from './Street';
import './scene.css';

export type SceneProps = {
  state: SceneName;
  /** The name on the sign. */
  name: string;
  /** The pointer is on the pay button. */
  peek?: boolean;
  /** The white panel over the scene: the shop stands in the middle of the room it leaves. */
  panel: React.RefObject<HTMLElement | null>;
};

const Behind = memo(() => <><Sky /><Buildings /><Facade /><Ground /></>);
const Shop = memo(() => (
  <>
    <path className="shade n6" d="M212 188v-20h60v-16h90v-16h396v16h90v16h60v20h4v17h-22v507h5v32H225v-32h5V205h-22v-17z" /><rect className="shade n7" x="-900" y="742" width="3300" height="800" />
    <g clipPath="url(#sc-doorway)"><Inside /><Door /></g>
    <path d="M300 396v346M820 396v346" stroke="#10293D" strokeWidth="10" /><path data-s="spill" d="M306 742h508l150 158H156z" fill="url(#sc-spill)" opacity="0" />
    <Sweep /><Awning /><SignLamps />
  </>
));
const InFront = memo(() => <><LampLight /><StreetLamp /><Plaque /><Padlock /><Plant x={250} delay={-1} /><Plant x={872} delay={-3} /><Cat /><Car /></>);

/** What the camera sees: the whole shop, in the middle of the room left by the panel (beside it, or above it on a phone). */
function view(stage: { w: number; h: number }, panel: DOMRect | null): string {
  const { w, h } = stage;
  const beside = !!panel && panel.width > 0 && panel.width < w * 0.75 && panel.top < h / 2;
  let k: number, x: number, y: number;
  if (!beside) {
    k = Math.min(h / 470, w / 640);
    x = 560 - w / 2 / k;
    y = 232;
  } else {
    const free = w - panel.width - 28;
    k = Math.min(Math.max(h / 900, w / 1440), free / 730);
    // The drawing itself is never mirrored: in English the panel is on the left, and the shop moves to the right.
    x = panel.left > w / 2 ? 560 - free / 2 / k : 560 - (w - free / 2) / k;
    y = 742 - (h * 0.825) / k;
  }
  return [x, y, w / k, h / k].map((v) => v.toFixed(1)).join(' ');
}

/** The shopfront (seen-state-screens-task.md). Drawn here, with no picture to fetch and no React context to need. */
export default function Scene({ state, name, peek = false, panel }: SceneProps) {
  const plaque = plaqueText(state);
  const svg = useRef<SVGSVGElement>(null);
  const motion = useRef<SceneMotion | null>(null);
  const shown = useRef<SceneName | null>(null);

  useLayoutEffect(() => {
    const el = svg.current!;
    const fit = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (w && h) el.setAttribute('viewBox', view({ w, h }, panel.current?.getBoundingClientRect() ?? null));
    };
    fit();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    watch?.observe(el);
    if (panel.current) watch?.observe(panel.current);
    return () => watch?.disconnect();
  }, [panel]);

  useEffect(() => {
    const el = svg.current!;
    motion.current = new SceneMotion(el, typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const pause = () => el.classList.toggle('is-paused', document.hidden);
    pause();
    document.addEventListener('visibilitychange', pause);
    return () => { document.removeEventListener('visibilitychange', pause); motion.current?.destroy(); motion.current = null; shown.current = null; };
  }, []);

  useEffect(() => {
    if (shown.current === state) { motion.current?.rewrite(plaque); return; }
    shown.current = state;
    void motion.current?.play(state, plaque);
  }, [state, plaque]);
  const peeked = useRef(false);
  useEffect(() => {
    if (peeked.current === peek) return;
    peeked.current = peek;
    motion.current?.peek(peek);
  }, [peek]);

  return (
    <svg ref={svg} data-scene={state} className="seen-scene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <Defs /><Behind /><Shop /><Sign name={name} /><InFront />
    </svg>
  );
}
