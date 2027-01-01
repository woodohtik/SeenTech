import React from 'react';

type Stop = [offset: number, color: string, opacity?: number];
const stops = (list: Stop[]) => list.map(([o, c, a], i) => <stop key={i} offset={o} stopColor={c} stopOpacity={a} />);
/** Down the shape unless `across`. */
const Line = ({ id, across, list }: { id: string; across?: boolean; list: Stop[] }) => <linearGradient id={`sc-${id}`} x2={across ? 1 : 0} y2={across ? 0 : 1}>{stops(list)}</linearGradient>;
const Round = ({ id, list, ...at }: { id: string; list: Stop[]; cx?: number; cy?: number; r?: number }) => <radialGradient id={`sc-${id}`} {...at}>{stops(list)}</radialGradient>;

const SHADE = '#0B2338';
const LAMP = '#FFE6A8';

/** The gradients, the door's slats and the sign's glow. */
export const Defs = () => (
  <defs>
    <Line id="night" list={[[0, '#04101C'], [0.45, '#0D3350'], [0.75, '#2D6C8E']]} />
    <Line id="sunset" list={[[0, '#1B4B70'], [0.42, '#6C9DB9'], [0.68, '#F6C79A']]} />
    <Line id="day" list={[[0, '#5DB4DF'], [0.45, '#BFE4F5'], [0.72, '#FFF2DD']]} />
    <Round id="moon" list={[[0, '#CFEFFF', 0.5], [0.45, '#CFEFFF', 0.16], [0.75, '#CFEFFF', 0.04], [1, '#CFEFFF', 0]]} />
    <Round id="sun" list={[[0, '#FFF9E6'], [0.18, '#FFF1C4', 0.95], [1, '#FFE9B0', 0]]} />
    <Line id="wall" across list={[[0, SHADE, 0.1], [0.3, SHADE, 0], [1, SHADE, 0.14]]} />
    <Line id="wallTop" list={[[0, '#fff', 0.4], [1, SHADE, 0.12]]} />
    <Line id="cloth" across list={[[0, SHADE, 0.22], [0.4, '#fff', 0.1], [1, SHADE, 0.26]]} />
    <Line id="clothDark" across list={[[0, '#000', 0.3], [0.45, '#8FC7DE', 0.22], [1, '#000', 0.35]]} />
    <Round id="room" cx={0.5} cy={0.25} r={0.8} list={[[0, '#FFF6DF', 0.95], [1, '#9A6A3A', 0.42]]} />
    <Line id="beam" list={[[0, '#FFF2C8', 0.55], [1, '#FFF2C8', 0]]} />
    <Line id="cone" list={[[0, LAMP, 0.5], [1, LAMP, 0.02]]} />
    <linearGradient id="sc-head" x1={1} x2={0}>{stops([[0, '#FFF3CF', 0.6], [1, '#FFF3CF', 0]])}</linearGradient>
    <Round id="pool" list={[[0, LAMP, 0.55], [1, LAMP, 0]]} />
    <Round id="blue" list={[[0, '#33C2F1', 0.5], [1, '#33C2F1', 0]]} />
    <Line id="spill" list={[[0, '#FFE3A6', 0.85], [1, '#FFE3A6', 0]]} />
    <Line id="slat" list={[[0, '#fff', 0.75], [0.35, '#fff', 0.12], [1, SHADE, 0.3]]} />
    <pattern id="sc-slats" width="520" height="17.3" patternUnits="userSpaceOnUse" y="396">
      <rect width="520" height="17.3" fill="url(#sc-slat)" /><rect y="15.3" width="520" height="2" fill={SHADE} opacity=".42" />
    </pattern>
    <Line id="shutter" across list={[[0, SHADE, 0.3], [0.24, '#fff', 0.18], [0.6, SHADE, 0.04], [1, SHADE, 0.34]]} />
    <Line id="awning" list={[[0, SHADE, 0.3], [0.5, '#fff', 0.1], [1, '#fff', 0.16]]} />
    <Line id="cast" list={[[0, '#04121F', 0.55], [1, '#04121F', 0]]} />
    <Line id="sign" list={[[0, '#163F5C'], [1, '#0A2438']]} />
    <linearGradient id="sc-brass" x2={1} y2={1}>{stops([[0, '#fff', 0.6], [0.45, '#fff', 0], [1, '#3B2A0A', 0.5]])}</linearGradient>
    <Line id="sweep" across list={[[0, '#FFF3CF', 0], [0.5, '#FFF3CF', 0.6], [1, '#FFF3CF', 0]]} />
    <filter id="sc-glow" x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="9" result="a" /><feMerge><feMergeNode in="a" /><feMergeNode in="a" /></feMerge></filter>
    <clipPath id="sc-doorway"><rect x="300" y="396" width="520" height={346} /></clipPath>
    <clipPath id="sc-front"><rect x="230" y="190" width="660" height="554" /></clipPath>
    <clipPath id="sc-tube"><rect x="306.7" y="248.7" width="506.6" height="68.6" rx="6" /></clipPath>
  </defs>
);
