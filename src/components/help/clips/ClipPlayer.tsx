/**
 * A help clip (seen-help-clips-real-task.md §3): a recording of Seen's own screens, muted, playing inline and
 * looping as soon as it opens. The line under it is text from i18n (not burnt into the video), the step's
 * whose time has come (manifest.steps, on `timeupdate`), and the progress lines fill from the same times.
 * A whole play is counted when the video ends or its time goes back to the start (onLoop: «شافه مرتين»).
 * It stops when it is closed or the page is hidden. With «تقليل الحركة», or a video that does not come:
 * the poster and the steps as a list, nothing playing, no error said.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { clipUrl, stepIndexAt, stepProgress, type ClipEntry } from './manifest';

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
  clip: ClipEntry;
  onLoop?: (n: number) => void;
  /** «↺ من الأول»: a new value starts the clip over. */
  restart?: number;
  /** The line's size: larger in the big view. */
  big?: boolean;
}

export function ClipPlayer({ clip, onLoop, restart = 0, big = false }: Props) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const last = useRef(0);
  const loops = useRef(0);
  const onLoopRef = useRef(onLoop);
  onLoopRef.current = onLoop;
  const still = reduced || failed;

  const counted = () => { loops.current += 1; onLoopRef.current?.(loops.current); };

  // Plays from the moment it opens; stops when closed, or while the page is hidden.
  useEffect(() => {
    const v = video.current;
    if (still || !v) return;
    const go = () => { Promise.resolve(v.play()).catch(() => undefined); };
    go();
    const onVisible = () => { if (document.hidden) v.pause(); else go(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      v.pause();
    };
  }, [still, clip.file]);

  // «↺ من الأول»
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    last.current = 0;
    setTime(0);
    Promise.resolve(v.play()).catch(() => undefined);
  }, [restart]);

  const onTime = () => {
    const now = video.current?.currentTime ?? 0;
    // The loop went round: the time came back near the start from near the end.
    if (last.current - now > clip.duration / 2) counted();
    last.current = now;
    setTime(now);
  };

  const idx = stepIndexAt(clip.steps, time);
  const frame = 'relative w-full overflow-hidden rounded-xl border border-border bg-surface-muted';

  return (
    <>
      {still ? (
        <img src={clipUrl(clip.poster)} alt="" className={cn(frame, 'block aspect-[9/5] object-cover')} />
      ) : (
        <video
          ref={video}
          src={clipUrl(clip.file)}
          poster={clipUrl(clip.poster)}
          muted
          playsInline
          loop
          preload="none"
          aria-hidden="true"
          onTimeUpdate={onTime}
          onEnded={() => { counted(); last.current = 0; }}
          onError={() => setFailed(true)}
          className={cn(frame, 'block aspect-[9/5]')}
        />
      )}
      {still ? (
        <ol className={cn('m-0 mt-2.5 mb-2.5 list-decimal space-y-1 ps-5 font-bold leading-relaxed text-content', big ? 'text-lg' : 'text-sm')}>
          {clip.steps.map((s) => <li key={s.capKey}>{t(s.capKey)}</li>)}
        </ol>
      ) : (
        <>
          <p data-clip-cap="" key={idx} aria-live="polite" className={`seen-enter-fade m-0 mt-2.5 mb-1.5 px-0.5 font-bold leading-relaxed text-content ${big ? 'min-h-14 text-lg' : 'min-h-11 text-sm'}`}>
            {t(clip.steps[idx].capKey)}
          </p>
          <div className="mb-2.5 flex gap-1 px-0.5" aria-hidden="true">
            {clip.steps.map((s, i) => (
              <i key={s.capKey} data-clip-dot="" data-done={String(i < idx)} className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-border not-italic">
                <b
                  className="absolute inset-0 bg-brand ltr:origin-left rtl:origin-right"
                  style={{ transform: `scaleX(${i < idx ? 1 : i > idx ? 0 : Math.round(stepProgress(clip.steps, clip.duration, i, time) * 100) / 100})` }}
                />
              </i>
            ))}
          </div>
        </>
      )}
    </>
  );
}
