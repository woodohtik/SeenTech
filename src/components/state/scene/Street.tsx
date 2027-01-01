import React from 'react';
import { after, each } from './draw';

const LEAVES = [-58, -38, -20, -4, 14, 30, 50];
export const Plant = ({ x, delay }: { x: number; delay: number }) => (
  <g transform={`translate(${x} 758)`}>
    <ellipse cx="0" cy="2" rx="30" ry="5" fill="#0B2338" opacity=".25" />
    <g className="sway" style={after(delay)}>{each(LEAVES, (a, i) => <path className={i % 2 ? 'leaf2' : 'leaf'} transform={`translate(0 -42) rotate(${a})`} d={`M0 0C-13-26-10-62 0-${84 - Math.abs(a) * 0.4}C10-62 13-26 0 0z`} />)}</g>
    <path d="M-23-46h46l-6 46h-34z" fill="#F0F4F6" /><path d="M4-46h19l-6 46H8z" fill="#0B2338" opacity=".13" /><rect x="-26" y="-52" width="52" height="9" rx="3" fill="#DCE4E9" />
    <path className="shade n5" d="M-26-52h52v9h-3l-6 43h-34l-6-43h-3z" />
  </g>
);

export const Cat = () => (
  <g transform="translate(690 764)">
    <ellipse cx="2" cy="1" rx="42" ry="5" fill="#04121F" opacity=".35" />
    <g className="breath">
      <path d="M-36 0C-40-24-12-34 10-31 36-28 42-12 38 0z" className="c1" /><path d="M0-31q4 8 1 15M12-31q5 7 3 14M24-27q5 6 4 12" className="c3" strokeWidth="3.5" />
      <path d="M-44-12C-44-24-33-28-26-27-17-26-12-18-14-8-16 1-40 2-44-12z" className="c2" /><path d="M-41-20l-3-13 11 7zM-25-27l8-9 2 14z" className="c1" />
      <path d="M-37-10q3 3 6 0M-26-10q3 3 6 0" stroke="#5A3212" strokeWidth="2" fill="none" strokeLinecap="round" /><path d="M-31-5l2 2 2-2z" fill="#5A3212" />
    </g>
    <path className="tail c4" d="M36-3C50-4 52 3 34 3 12 4-6 4-18 1" strokeWidth="9" />
  </g>
);

/** A car passes at night, and its light crosses the front (Sweep). */
export const Car = () => (
  <g data-s="car" className="fade"><g className="car"><g transform="translate(0 872)">
    <path d="M-330-16L0-44V6z" fill="url(#sc-head)" transform="translate(6 10)" /><ellipse cx="130" cy="28" rx="140" ry="8" fill="#020A12" opacity=".5" />
    <path d="M0 20V-8Q2-22 24-25L66-30Q92-62 126-62H176Q206-62 226-32L252-27Q264-24 264-8V20z" fill="#123B57" /><path d="M76-31Q96-54 124-54H138V-31zM146-54h28q20 0 36 23h-64z" fill="#9CC7DC" opacity=".75" />
    <path d="M0-4h264" stroke="#7FB3CC" strokeOpacity=".4" strokeWidth="2" /><rect x="-2" y="-12" width="14" height="9" rx="4" fill="#FFF3CF" /><rect x="254" y="-12" width="11" height="10" rx="3" fill="#FF5A4A" />
    {each([56, 206], (x) => <><circle cx={x} cy="20" r="21" fill="#071520" /><circle cx={x} cy="20" r="10" fill="#8FA5B3" /></>)}
  </g></g></g>
);
export const Sweep = () => <g clipPath="url(#sc-front)"><g data-s="sweep" className="fade"><rect className="sweep" x="400" y="190" width="330" height="554" fill="url(#sc-sweep)" /></g></g>;
