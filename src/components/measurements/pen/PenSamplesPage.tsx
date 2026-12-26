import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { DigitSet, Stroke } from '../../../lib/pen/readNumber';
import { PEN_PROMPTS, promptLabel, type PenPrompt, type PenSampleFile } from '../../../lib/pen/samples';

// seen-measure-pen-task.md, phase 0: the founder and two of the staff write the 40 measurements
// here with a pen. Nothing is read and nothing is sent: the ink stays on this device (kept as it
// is written, so a reload loses nothing) until the writer saves it as a file, which goes to
// docs/founder/pen/ for scripts/pen/accuracy.ts. On staging and in development only
// (MeasurementsTokenPage.tsx). An internal page: Arabic only.

const WRITERS = ['كاتب 1', 'كاتب 2', 'كاتب 3'] as const;
const FORM_HINT: Record<PenPrompt['form'], string> = {
  whole: 'رقم كامل',
  slash: 'الكسر بخط مايل، مثل ما في الرقم',
  stacked: 'الكسر واحد فوق الثاني، والخط بينهم',
  decimal: 'بفاصلة',
};

type Saved = { samples: Record<string, Stroke[]>; index: number; pointers: Record<string, number> };
const keyOf = (set: DigitSet, writer: string) => `seen.penSamples.v1.${set}.${writer}`;
const load = (k: string): Saved => {
  try { const v = JSON.parse(localStorage.getItem(k) || ''); if (v && v.samples) return v; } catch { /* a new writer */ }
  return { samples: {}, index: 0, pointers: {} };
};

/** The measurement as it is asked for: a fraction one over the other is drawn one over the other. */
function PromptText({ p, set }: { p: PenPrompt; set: DigitSet }) {
  const label = promptLabel(p, set);
  if (p.form !== 'stacked') return <span dir="ltr">{label}</span>;
  const [whole, frac] = label.split(' ');
  const [n, d] = frac.split('/');
  return (
    <span dir="ltr" className="inline-flex items-center gap-3">
      <span>{whole}</span>
      <span className="inline-flex flex-col items-center text-[0.55em] leading-none">
        <span>{n}</span><span className="block w-full border-t-2 border-current my-1" /><span>{d}</span>
      </span>
    </span>
  );
}

function InkPad({ strokes, onChange }: { strokes: Stroke[]; onChange: (s: Stroke[], pointer: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<{ id: number; type: string; t0: number; st: Stroke[] } | null>(null);
  const penSeen = useRef(false);

  const draw = useCallback((st: Stroke[]) => {
    const c = canvas.current, b = box.current;
    if (!c || !b) return;
    const r = window.devicePixelRatio || 1, w = b.clientWidth, h = b.clientHeight;
    if (c.width !== w * r) { c.width = w * r; c.height = h * r; c.style.width = `${w}px`; c.style.height = `${h}px`; }
    const cx = c.getContext('2d');
    if (!cx) return;
    cx.setTransform(r, 0, 0, r, 0, 0);
    cx.clearRect(0, 0, w, h);
    cx.strokeStyle = '#0F6E96'; cx.lineWidth = 3.4; cx.lineCap = 'round'; cx.lineJoin = 'round';
    for (const s of st) {
      cx.beginPath();
      s.forEach(([x, y], i) => (i ? cx.lineTo(x, y) : cx.moveTo(x, y)));
      if (s.length < 2) cx.lineTo(s[0][0] + 0.1, s[0][1]);
      cx.stroke();
    }
  }, []);
  useEffect(() => draw(strokes), [strokes, draw]);

  const at = (e: { clientX: number; clientY: number }, t0: number) => {
    const r = box.current!.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10, Math.round(performance.now() - t0)];
  };
  const down = (e: React.PointerEvent) => {
    if (e.pointerType === 'pen') penSeen.current = true;
    // The palm: once a pen has written here, a touch writes nothing.
    if (live.current || (e.pointerType === 'touch' && penSeen.current)) return;
    e.preventDefault();
    box.current!.setPointerCapture(e.pointerId);
    const t0 = performance.now();
    live.current = { id: e.pointerId, type: e.pointerType, t0, st: [...strokes, [at(e, t0)]] };
    draw(live.current.st);
  };
  const move = (e: React.PointerEvent) => {
    const L = live.current;
    if (!L || L.id !== e.pointerId) return;
    const s = L.st[L.st.length - 1];
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const q of events.length ? events : [e.nativeEvent]) {
      const p = at(q, L.t0), l = s[s.length - 1];
      if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 1.2) s.push(p);
    }
    draw(L.st);
  };
  const up = (e: React.PointerEvent) => {
    const L = live.current;
    if (!L || L.id !== e.pointerId) return;
    live.current = null;
    onChange(L.st, L.type);
  };

  return (
    <div
      ref={box}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      className="relative h-60 w-full select-none rounded-xl border-2 border-dashed border-slate-300 bg-white"
      style={{ touchAction: 'none' }}
      aria-label="مكان الكتابة"
    >
      {/* A field the size of the app's, to write over it as one would there. */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-12 w-36 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-slate-300 bg-slate-50" />
      <canvas ref={canvas} className="pointer-events-none absolute inset-0" />
    </div>
  );
}

export default function PenSamplesPage() {
  const [writer, setWriter] = useState<string | null>(null);
  const [set, setSet] = useState<DigitSet>('w');
  const [saved, setSaved] = useState<Saved | null>(null);
  const k = writer ? keyOf(set, writer) : '';

  useEffect(() => { if (writer) setSaved(load(keyOf(set, writer))); }, [writer, set]);
  useEffect(() => { if (k && saved) localStorage.setItem(k, JSON.stringify(saved)); }, [k, saved]);

  if (!writer || !saved) {
    return (
      <main dir="rtl" className="mx-auto max-w-xl space-y-6 p-6">
        <h1 className="text-2xl font-bold">عينات الكتابة بالقلم</h1>
        <p className="text-slate-600">اكتب 40 مقاس بالقلم، كل واحد فوق الخانة مثل ما تكتبه في الطلب. ما ينقرا شي هنا، وما يطلع شي من الجهاز إلا لما تحفظ الملف.</p>
        <div className="space-y-2">
          <b>الأرقام</b>
          <div className="flex gap-2">
            {(['w', 'a'] as const).map((s) => (
              <button key={s} type="button" onClick={() => setSet(s)} className={`min-h-[44px] rounded-lg border px-4 ${set === s ? 'border-sky-700 bg-sky-50 font-bold' : 'border-slate-300'}`}>
                {s === 'w' ? '1 2 3' : '١ ٢ ٣'}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <b>مين يكتب؟</b>
          <div className="flex gap-2">
            {WRITERS.map((w) => (
              <button key={w} type="button" onClick={() => setWriter(w)} className="min-h-[44px] rounded-lg border border-slate-300 px-4">{w}</button>
            ))}
          </div>
        </div>
      </main>
    );
  }

  const p = PEN_PROMPTS[Math.min(saved.index, PEN_PROMPTS.length - 1)];
  const finished = saved.index >= PEN_PROMPTS.length;
  const ink = saved.samples[p.id] ?? [];
  const written = PEN_PROMPTS.filter((x) => saved.samples[x.id]?.length).length;
  const go = (index: number) => setSaved({ ...saved, index: Math.max(0, Math.min(PEN_PROMPTS.length, index)) });

  const download = () => {
    const pointer = Object.entries(saved.pointers).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'unknown';
    const file: PenSampleFile = {
      version: 1, set, writer, at: new Date().toISOString(),
      device: { pointer, width: window.innerWidth, height: window.innerHeight },
      samples: PEN_PROMPTS.filter((x) => saved.samples[x.id]?.length).map((x) => ({ id: x.id, strokes: saved.samples[x.id] })),
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' }));
    a.download = `pen-${set === 'w' ? '123' : 'ar'}-${WRITERS.indexOf(writer as typeof WRITERS[number]) + 1}-${file.at.slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <main dir="rtl" className="mx-auto max-w-2xl space-y-5 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <b>{writer} · {set === 'w' ? '1 2 3' : '١ ٢ ٣'}</b>
        <span className="text-slate-600">انكتب {written} من {PEN_PROMPTS.length}</span>
        <button type="button" onClick={() => setWriter(null)} className="min-h-[44px] rounded-lg border border-slate-300 px-3">تغيير الكاتب</button>
      </header>

      {finished ? (
        <section className="space-y-4 rounded-xl border border-slate-200 p-6 text-center">
          <h2 className="text-xl font-bold">خلصت، شكراً</h2>
          <p className="text-slate-600">احفظ الملف وأرسله للمؤسس. الملف فيه الخطوط بس، بدون أي اسم.</p>
          <div className="flex justify-center gap-2">
            <button type="button" onClick={download} className="min-h-[44px] rounded-lg bg-sky-700 px-5 font-bold text-white">احفظ الملف</button>
            <button type="button" onClick={() => go(0)} className="min-h-[44px] rounded-lg border border-slate-300 px-4">راجع من الأول</button>
          </div>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="text-center">
            <div className="text-sm text-slate-500">{saved.index + 1} من {PEN_PROMPTS.length} · {FORM_HINT[p.form]}</div>
            <div className="mt-2 text-5xl font-bold"><PromptText p={p} set={set} /></div>
          </div>
          <InkPad
            key={p.id}
            strokes={ink}
            onChange={(st, type) => setSaved({ ...saved, samples: { ...saved.samples, [p.id]: st }, pointers: { ...saved.pointers, [type]: (saved.pointers[type] ?? 0) + 1 } })}
          />
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" onClick={() => go(saved.index - 1)} disabled={saved.index === 0} className="min-h-[44px] rounded-lg border border-slate-300 px-4 disabled:opacity-40">السابق</button>
            <button type="button" onClick={() => setSaved({ ...saved, samples: { ...saved.samples, [p.id]: [] } })} disabled={!ink.length} className="min-h-[44px] rounded-lg border border-slate-300 px-4 disabled:opacity-40">امسح</button>
            <button type="button" onClick={() => go(saved.index + 1)} disabled={!ink.length} className="min-h-[44px] rounded-lg bg-sky-700 px-6 font-bold text-white disabled:opacity-40">التالي</button>
          </div>
          {written > 0 && <button type="button" onClick={download} className="text-sm text-sky-800 underline">احفظ اللي انكتب لين الحين</button>}
        </section>
      )}
    </main>
  );
}
