import React from 'react';
import { after, each, rep, rnd } from './draw';

const STARS = Array.from({ length: 70 }, () => ({ delay: -Number((rnd() * 4).toFixed(2)), x: (rnd() * 1440) | 0, y: (rnd() * 330) | 0, r: Number((0.7 + rnd() * 1.5).toFixed(1)) }));
const CLOUDS = [[60, 1, 0], [130, 0.7, -26], [40, 0.55, -48]] as const;
const BIRDS = [[0, 90], [46, 112], [88, 84]] as const;
const all = { x: -900, y: -400, width: 3300, height: 1300 };

/** Night, with the sunset and the day over it; the stars and the moon, the sun, the clouds and the birds. */
export const Sky = () => (
  <>
    <rect {...all} fill="url(#sc-night)" />
    <rect {...all} data-s="sunset" className="fade" fill="url(#sc-sunset)" opacity="0" />
    <rect {...all} data-s="day" className="fade" fill="url(#sc-day)" opacity="0" />
    <g data-s="stars" className="fade">
      {rep(STARS.length, (i) => <circle className="tw" style={after(STARS[i].delay)} cx={STARS[i].x} cy={STARS[i].y} r={STARS[i].r} fill="#DFF5FF" />)}
      <g transform="translate(72 -14)"><circle cx="120" cy="112" r="190" fill="url(#sc-moon)" /><path d="M142 70a46 46 0 1 0 22 62 38 38 0 0 1-22-62z" fill="#F1FAFF" /></g>
    </g>
    <g data-s="sun"><circle cx="150" cy="170" r="230" fill="url(#sc-sun)" /><circle cx="150" cy="170" r="42" fill="#FFFDF4" /></g>
    <g data-s="clouds" className="fade" opacity="0">
      {each(CLOUDS, ([y, s, d]) => (
        <g className="cloud" style={after(d)}><g transform={`translate(0 ${y}) scale(${s})`} fill="#fff" opacity=".9">
          <rect x="0" y="40" width="250" height="44" rx="22" /><circle cx="90" cy="42" r="40" /><circle cx="150" cy="30" r="52" /><circle cx="200" cy="52" r="30" />
        </g></g>
      ))}
      <g className="bird">{each(BIRDS, ([x, y]) => <path className="wing" d={`M${x} ${y}q9-12 18 0 9-12 18 0`} stroke="#2B5570" strokeWidth="3" fill="none" strokeLinecap="round" />)}</g>
    </g>
  </>
);
