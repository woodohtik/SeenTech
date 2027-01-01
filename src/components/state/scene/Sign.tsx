import React, { useLayoutEffect, useRef, useState } from 'react';
import { rep } from './draw';

const SIZE = 50;
const SMALLEST = 28;
const ROOM = 450;

/** The size that fits the board; a name too long even at the smallest size ends with «…». */
function useFitted(name: string) {
  const ref = useRef<SVGTextElement>(null);
  const [fit, setFit] = useState({ text: name, size: SIZE });
  useLayoutEffect(() => {
    let alive = true;
    const measure = () => {
      const el = ref.current;
      if (!alive || !el) return;
      let text = name;
      let size = SIZE;
      // jsdom has no text lengths.
      if (typeof el.getComputedTextLength === 'function') {
        const shown = el.textContent;
        const width = (s: string) => { el.textContent = s; return (el.getComputedTextLength() * SIZE) / parseFloat(getComputedStyle(el).fontSize || `${SIZE}`); };
        size = Math.min(SIZE, (SIZE * ROOM) / Math.max(1, width(name)));
        if (size < SMALLEST) {
          size = SMALLEST;
          const letters = [...name];
          while (letters.length > 1 && (width(`${letters.join('').trim()}…`) * SMALLEST) / SIZE > ROOM) letters.pop();
          text = `${letters.join('').trim()}…`;
        }
        el.textContent = shown;
      }
      setFit((was) => (was.text === text && was.size === size ? was : { text, size }));
    };
    measure();
    void document.fonts?.ready.then(measure);
    return () => { alive = false; };
  }, [name]);
  return { ref, ...fit };
}

/**
 * The board with the shop's name in neon. Without a name: an empty frame and a cursor, waiting for one.
 * The light running round the frame is one long dashed line on each side, so that only a transform moves.
 */
export const Sign = ({ name }: { name: string }) => {
  const { ref, text, size } = useFitted(name);
  const words = { x: 560, y: 299, textAnchor: 'middle' as const, direction: /[\u0590-\u08FF]/.test(name) ? 'rtl' : 'ltr', style: { fontSize: size, fontWeight: 800 } };
  const side = { stroke: '#7ADCFB', strokeWidth: 2.5, strokeDasharray: '150 149' };
  return (
    <g data-s="sign" className="sign">
      <path d="M306 326l8 8h500l8-8z" fill="#050F19" /><rect x="298" y="240" width="524" height="86" rx="7" fill="#0A2236" /><rect x="304" y="246" width="512" height="74" rx="5" fill="url(#sc-sign)" />
      <g data-s="tube" className="tube">
        <rect className="steady" x="308" y="250" width="504" height="66" rx="5" fill="none" stroke="#7ADCFB" strokeWidth="2.5" />
        <g className="running" clipPath="url(#sc-tube)">
          <path className="run-right" d="M9 250H812" {...side} /><path className="run-down" d="M812-254V316" {...side} />
          <path className="run-left" d="M1382 316H308" {...side} /><path className="run-up" d="M308 1390V250" {...side} />
        </g>
      </g>
      <g data-s="neonOff"><text ref={ref} {...words} fill="#2C4A60">{text}</text></g>
      <g data-s="neon"><g filter="url(#sc-glow)"><text {...words} fill="#33C2F1">{text}</text></g><text {...words} fill="#F4FCFF">{text}</text></g>
      <g data-s="blank" opacity="0"><rect x="330" y="262" width="460" height="42" rx="6" fill="none" stroke="#7ADCFB" strokeWidth="2.5" strokeDasharray="10 9" /><rect className="cursor" x="558" y="268" width="4" height="30" fill="#F4FCFF" /></g>
      <g data-s="sparks" transform="translate(806 262)">
        {rep(9, (i) => <path className="spark" style={{ '--x': `${-30 + i * 9}px`, '--y': `${34 + ((i * 37) % 50)}px`, animationDelay: `${(i % 4) * 0.05}s` } as React.CSSProperties} d="M0 0l5 7" stroke="#FFD27A" strokeWidth="3" strokeLinecap="round" />)}
      </g>
    </g>
  );
};
