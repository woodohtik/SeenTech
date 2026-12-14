/**
 * The help clips' engine (seen-help-clips-task.md, phase 1). A 356 x 210 scene, scaled to the
 * width it is given. Each step: the pointer goes to the step's element (`data-k`), presses it
 * when the step presses, the scene takes the step's state, the line under it changes, and the
 * step's progress line fills. After the last step it starts again and calls onLoop(n).
 * With «تقليل الحركة»: the pointer does not travel and nothing animates; each step lands at once.
 * Unmounted, it stops: every timer is cleared.
 */
import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CLIP_LEAD_MS, CLIP_TAIL_MS, LAND_CLICK_MS, LAND_POINT_MS, PRESS_MS, stepMs } from './timing';
import type { ClipScene } from './types';

export const SCENE_W = 356;
export const SCENE_H = 210;

const MotionContext = createContext(false);
/** The scene's parts ask this: type letter by letter, or show the word at once. */
export const useClipReducedMotion = () => useContext(MotionContext);

function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => {
    try { return window.matchMedia(query).matches; } catch { return false; }
  });
  useEffect(() => {
    let mql: MediaQueryList;
    try { mql = window.matchMedia(query); } catch { return; }
    const on = () => setReduced(mql.matches);
    mql.addEventListener?.('change', on);
    return () => mql.removeEventListener?.('change', on);
  }, []);
  return reduced;
}

interface Props {
  scene: ClipScene;
  onLoop?: (n: number) => void;
  /** «↺ من الأول»: a new value starts the clip over. */
  restart?: number;
  /** The line's size: larger in the big view. */
  big?: boolean;
}

export function ClipPlayer({ scene, onLoop, restart = 0, big = false }: Props) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [s, setS] = useState<object>(scene.initial);
  const [step, setStep] = useState(-1);
  const [cursor, setCursor] = useState<{ at?: string; click: number }>({ click: 0 });
  const [pos, setPos] = useState({ x: SCENE_W * 0.85, y: SCENE_H * 0.85 });
  const [scale, setScale] = useState(1);
  const stage = useRef<HTMLDivElement>(null);
  const sceneEl = useRef<HTMLDivElement>(null);
  const onLoopRef = useRef(onLoop);
  onLoopRef.current = onLoop;

  // Fit the scene to the width it has.
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth > 0 ? el.clientWidth / SCENE_W : 1);
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The clip's clock.
  useEffect(() => {
    let timers: number[] = [];
    let loops = 0;
    const later = (ms: number, f: () => void) => { timers.push(window.setTimeout(f, ms)); };
    // With «تقليل الحركة» a step lands at once, in the same moment.
    const soon = (ms: number, f: () => void) => (reduced ? f() : later(ms, f));
    const clear = () => { timers.forEach((id) => window.clearTimeout(id)); timers = []; };
    const run = () => {
      clear();
      setS(scene.initial);
      setStep(-1);
      setCursor({ click: 0 });
      let at = CLIP_LEAD_MS;
      scene.steps.forEach((st, i) => {
        later(at, () => {
          setStep(i);
          setCursor((c) => ({ at: st.at ?? c.at, click: 0 }));
          if (st.click) soon(PRESS_MS, () => setCursor((c) => ({ ...c, click: c.click + 1 })));
          soon(st.click ? LAND_CLICK_MS : LAND_POINT_MS, () => {
            setS((prev) => ({ ...prev, ...st.state }));
            for (const next of st.then ?? []) soon(next.after, () => setS((prev) => ({ ...prev, ...next.state })));
          });
        });
        at += stepMs(st);
      });
      later(at + CLIP_TAIL_MS, () => { loops += 1; onLoopRef.current?.(loops); run(); });
    };
    run();
    return clear;
  }, [scene, reduced, restart]);

  // The pointer goes to its element (in the scene's own pixels).
  useLayoutEffect(() => {
    const root = sceneEl.current;
    const target = cursor.at ? root?.querySelector<HTMLElement>(`[data-k="${cursor.at}"]`) : null;
    if (!root || !target) return;
    const a = target.getBoundingClientRect();
    const b = root.getBoundingClientRect();
    const k = scale || 1;
    setPos({ x: (a.left - b.left + a.width * 0.55) / k, y: (a.top - b.top + a.height * 0.55) / k });
  }, [cursor.at, scale]);

  const { Scene } = scene;
  return (
    <MotionContext.Provider value={reduced}>
      <div ref={stage} className="relative w-full overflow-hidden rounded-xl border border-border bg-surface-muted" style={{ aspectRatio: `${SCENE_W} / ${SCENE_H}` }} aria-hidden="true">
        <div ref={sceneEl} className="absolute top-0 text-content ltr:origin-top-left rtl:origin-top-right" style={{ width: SCENE_W, height: SCENE_H, insetInlineStart: 0, transform: `scale(${scale})` }}>
          <Scene s={s} />
          <div
            data-clip-cursor=""
            data-at={cursor.at ?? ''}
            data-click={String(cursor.click > 0)}
            className="pointer-events-none absolute z-20 size-4"
            style={{ left: pos.x, top: pos.y, transition: reduced ? 'none' : 'left 0.7s cubic-bezier(.3,.7,.3,1), top 0.7s cubic-bezier(.3,.7,.3,1)' }}
          >
            <svg width="16" height="20" viewBox="0 0 16 20" className="block drop-shadow-sm"><path d="M1 1l13 9-6 1 3.5 7-2.6 1.2L5.5 12 1 16z" fill="var(--color-content)" stroke="var(--color-surface)" strokeWidth="1.2" /></svg>
            {cursor.click > 0 && <span key={cursor.click} className="seen-clip-tap absolute -start-[7px] -top-[7px] size-4 rounded-full border-2 border-brand" />}
          </div>
        </div>
      </div>
      <p data-clip-cap="" key={step} aria-live="polite" className={`seen-enter-fade m-0 mt-2.5 mb-1.5 px-0.5 font-bold leading-relaxed text-content ${big ? 'min-h-14 text-lg' : 'min-h-11 text-sm'}`}>
        {step >= 0 ? t(scene.steps[step].capKey) : ' '}
      </p>
      <div className="mb-2.5 flex gap-1 px-0.5" aria-hidden="true">
        {scene.steps.map((st, i) => (
          <i key={i} data-clip-dot="" data-done={String(i < step)} className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-border not-italic">
            <b
              key={i === step ? `run-${step}-${restart}` : 'still'}
              className="absolute inset-0 bg-brand ltr:origin-left rtl:origin-right"
              style={i < step || (i === step && reduced) ? { transform: 'scaleX(1)' } : i === step ? { animation: `seen-clip-fill ${stepMs(st)}ms linear forwards` } : { transform: 'scaleX(0)' }}
            />
          </i>
        ))}
      </div>
    </MotionContext.Provider>
  );
}
