import React from 'react';
import './Sky'; // its stars take the first numbers of rnd, as in the mockup
import { each, rep, rnd } from './draw';

type Box = { x: number; y: number; w: number; h: number };
type Tower = Box & { mast?: number };
type Block = Box & { lit: { x: number; y: number }[] };

const towers: Tower[] = [];
const blocks: Block[] = [];
const addTowers = (x: number, end: number) => {
  while (x < end) {
    const w = 46 + rnd() * 70, h = 90 + rnd() * 190;
    towers.push({ x: x | 0, y: (560 - h) | 0, w: w | 0, h: (h + 200) | 0, mast: rnd() > 0.6 ? (x + w / 2) | 0 : undefined });
    x += w + 4;
  }
};
const addBlocks = (x: number, end: number) => {
  while (x < end) {
    const w = 70 + rnd() * 80, h = 60 + rnd() * 120;
    const lit: Block['lit'] = [];
    for (let k = 0; k < 5; k++) if (rnd() > 0.35) lit.push({ x: (x + 10 + rnd() * (w - 24)) | 0, y: (600 - h + rnd() * (h - 10)) | 0 });
    blocks.push({ x: x | 0, y: (590 - h) | 0, w: w | 0, h: (h + 200) | 0, lit });
    x += w + 8;
  }
};
addTowers(-60, 1500);
addBlocks(-40, 1500);

const LINE = { stroke: '#0B2338', strokeWidth: 3 };
const Arch = ({ x, y, w, h, lit }: Box & { lit?: boolean }) => (
  <>
    <path className="trim" d={`M${x - 6} ${y + h + 6}V${y + w / 2}a${w / 2 + 6} ${w / 2 + 6} 0 0 1 ${w + 12} 0V${y + h + 6}z`} />
    <path className={lit ? 'win' : 'near2'} d={`M${x} ${y + h}V${y + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y + h}z`} />
    <path d={`M${x + w / 2} ${y}V${y + h}M${x} ${y + h * 0.55}H${x + w}`} stroke="#0B2338" strokeOpacity=".35" strokeWidth="3" />
    <rect className="trim" x={x - 10} y={y + h + 4} width={w + 20} height="7" rx="2" />
  </>
);
/** A mashrabiya. */
const Lattice = ({ x, y, w, h }: Box) => (
  <>
    <rect className="trim" x={x - 6} y={y - 10} width={w + 12} height="12" /><rect className="near2" x={x} y={y} width={w} height={h} />
    <g stroke="#0B2338" strokeOpacity=".3" strokeWidth="2">
      {rep(Math.floor(w / 11), (i) => <path d={`M${x + 11 * (i + 1) - 4} ${y}v${h}`} />)}
      {rep(Math.floor(h / 11), (i) => <path d={`M${x} ${y + 11 * (i + 1) - 4}h${w}`} />)}
    </g>
    <path className="trim" d={`M${x - 6} ${y + h}h${w + 12}l-12 14h${-(w - 12)}z`} />
  </>
);

/** The city behind, and the houses on both sides of the shop. */
export const Buildings = () => (
  <>
    {each(towers, (b) => <><rect className="far" x={b.x} y={b.y} width={b.w} height={b.h} />{b.mast !== undefined && <path className="far" d={`M${b.mast} ${b.y - 38}l5 40h-10z`} />}</>)}
    {each(blocks, (b) => <><rect className="mid" x={b.x} y={b.y} width={b.w} height={b.h} />{each(b.lit, (l) => <rect className="win" opacity=".55" x={l.x} y={l.y} width="6" height="9" />)}</>)}
    <rect className="near" x="-900" y="262" width="1130" height="490" /><rect className="trim" x="-900" y="250" width="1140" height="14" />
    {/* Left of the mockup's own edge: seen only when the panel is on the left (English). */}
    <Arch x={-120} y={300} w={46} h={70} /><Arch x={-230} y={300} w={46} h={70} lit /><Lattice x={-220} y={440} w={90} h={100} /><Arch x={-90} y={440} w={46} h={76} />
    <Arch x={28} y={300} w={46} h={70} lit /><Arch x={140} y={300} w={46} h={70} /><Lattice x={20} y={430} w={64} h={96} /><Arch x={140} y={440} w={46} h={76} lit />
    <rect className="near2" x="20" y="604" width="76" height="140" /><rect className="trim" x="12" y="596" width="92" height="10" /><path d="M58 606v136" {...LINE} strokeOpacity=".3" />
    <rect className="near2" x="128" y="612" width="74" height="92" /><rect className="win" opacity=".8" x="135" y="619" width="60" height="78" />
    <rect className="near" x="890" y="306" width="1510" height="446" /><rect className="trim" x="880" y="294" width="1520" height="14" />
    <Lattice x={930} y={352} w={90} h={110} /><Arch x={1070} y={352} w={50} h={80} lit /><Arch x={1180} y={352} w={50} h={80} /><Arch x={1290} y={352} w={50} h={80} lit />
    <rect className="near2" x="925" y="560" width="120" height="184" /><rect className="trim" x="917" y="550" width="136" height="12" /><Arch x={1110} y={560} w={60} h={110} />
  </>
);
