import React from 'react';
import { after, each, rep } from './draw';

/** A tailor's form with a garment on it. */
const Form = ({ x, scale, children }: { x: number; scale: number; children: React.ReactNode }) => (
  <g transform={`translate(${x} 510) scale(${scale})`}>
    <ellipse cx="0" cy="216" rx="26" ry="5" fill="#3A2716" opacity=".35" /><path d="M0 186v28M-17 216q17-9 34 0" stroke="#5A3D24" strokeWidth="5" fill="none" strokeLinecap="round" />
    <path d="M-8-8v-10a8 8 0 0 1 16 0v10z" fill="#C9A47B" /><ellipse cx="0" cy="-20" rx="8.5" ry="4" fill="#8A613B" />
    {children}
  </g>
);
const THOBE = 'M-12-7C-20-3-29-1-34 6L-50 104-37 109-27 52-37 192Q0 200 37 192L27 52 37 109 50 104 34 6C29-1 20-3 12-7Q0 0-12-7z';
const Thobe = () => (
  <>
    <path d={THOBE} fill="#FDFEFF" /><path d={THOBE} fill="url(#sc-cloth)" /><path d="M-12-7Q0 3 12-7l1 9Q0 11-13 2z" fill="#E6EDF1" /><path d="M0 5v62" stroke="#B7C6D0" strokeWidth="5" />
    <g fill="#8FA5B3">{rep(5, (i) => <circle cx="0" cy={12 + i * 12} r="1.5" />)}</g><path d="M9 34h13v13q-6.5 6-13 0z" fill="none" stroke="#B7C6D0" strokeWidth="1.6" />
    <path d="M-15 84l-5 104M13 92l6 98M-3 100l-2 92" stroke="#9DB1BE" strokeOpacity=".5" strokeWidth="2" fill="none" />
  </>
);
const Bisht = () => (
  <>
    <path d={THOBE} fill="#FDFEFF" /><path d="M0 6v64" stroke="#B7C6D0" strokeWidth="4" />
    <path d="M-13-8C-24-4-36 0-42 8L-58 120-46 196Q-24 202-8 196L-7 30zM13-8C24-4 36 0 42 8L58 120 46 196Q24 202 8 196L7 30z" fill="#3B2A20" />
    <path d="M-13-8L-7 30-8 196M13-8L7 30 8 196" stroke="#D9AE57" strokeWidth="5" fill="none" /><path d="M-36 20l-10 170M36 20l10 170" stroke="#000" strokeOpacity=".25" strokeWidth="3" />
  </>
);
const ABAYA = 'M-11-7C-20-3-29 0-33 8L-62 98-42 114-31 62-50 194Q0 206 50 194L31 62 42 114 62 98 33 8C29 0 20-3 11-7Q0 0-11-7z';
const Abaya = () => (
  <>
    <path d={ABAYA} fill="#16202B" /><path d={ABAYA} fill="url(#sc-clothDark)" /><path d="M0 0v200" stroke="#53A9C9" strokeWidth="2" />
    <path d="M-5-2v202M5-2v202" stroke="#53A9C9" strokeOpacity=".5" strokeWidth="1.5" strokeDasharray="2 5" /><path d="M-60 99l19 14M60 99L41 113" stroke="#53A9C9" strokeWidth="4" />
  </>
);
const DRESS = 'M-20 2Q-10 12 0 6 10 12 20 2L24 8 18 62Q52 120 56 192 28 204 0 199-28 204-56 192-52 120-18 62L-24 8z';
const Dress = () => (
  <>
    <path d={DRESS} fill="#1482AF" /><path d={DRESS} fill="url(#sc-cloth)" /><path d="M-18 60Q0 68 18 60l1 8Q0 76-19 68z" fill="#0E2A42" />
    <path d="M-9 74Q-24 130-28 198M9 74Q24 130 28 198M0 74v124" stroke="#0A567A" strokeOpacity=".6" strokeWidth="2.5" fill="none" />
  </>
);

const CLOTH = ['#1482AF', '#F5F1E8', '#16324A', '#C98F4E', '#8FBFD2', '#7C4B3A', '#E6DCC6', '#3E7F6A'];
/** Three shelves of cloth: rolls standing, or folded. */
const Shelves = () => (
  <>
    <rect x="462" y="440" width="196" height="200" fill="#8A5E38" /><rect x="468" y="446" width="184" height="190" fill="#5B3A20" />
    {rep(3, (r) => {
      const y = 502 + r * 62;
      return (
        <>
          <rect x="462" y={y} width="196" height="7" fill="#A87547" />
          {rep(4, (c) => {
            const x = 474 + c * 45;
            if ((r + c) % 3 === 1) return rep(3, (k) => <><rect x={x + k * 12} y={y - 44} width="11" height="44" rx="4" fill={CLOTH[(r * 4 + c + k * 3) % 8]} /><ellipse cx={x + 5.5 + k * 12} cy={y - 43} rx="5" ry="2.4" fill="#fff" opacity=".5" /></>);
            return rep(4, (k) => <rect x={x} y={y - 10 - k * 10} width="36" height="9" rx="3" fill={CLOTH[(r * 3 + c * 2 + k * 5) % 8]} />);
          })}
        </>
      );
    })}
  </>
);
const Counter = () => (
  <>
    <path d="M462 640h196l12 12H450z" fill="#D9A972" /><rect x="450" y="652" width="220" height="70" fill="#9A6A3F" /><rect x="458" y="660" width="204" height="54" rx="3" fill="#7F5430" />
    {rep(6, (i) => <path d={`M${492 + i * 34} 660v54`} stroke="#5F3D20" strokeWidth="2" />)}
    <path d="M524 640l8-34h42l-8 34z" fill="#10293D" /><path d="M530 636l6-26h32l-6 26z" fill="#9BE0FA" /><path d="M604 640v-11q0-7 7-7h26v8h-8v10z" fill="#16324A" />
    <rect x="600" y="636" width="44" height="5" rx="2" fill="#16324A" /><rect x="478" y="630" width="32" height="10" rx="4" fill="#1482AF" />
  </>
);

const Pendants = () => (
  <>
    {each([372, 560, 748], (x, i) => (
      <>
        <g className="pend" style={after(-i * 1.7)}>
          <path d={`M${x} 396v34`} stroke="#3A2716" strokeWidth="2.5" /><path d={`M${x - 15} 444q0-15 15-15t15 15z`} fill="#16324A" /><ellipse cx={x} cy="445" rx="11" ry="5" fill="#FFF3D2" />
        </g>
        <path d={`M${x - 13} 446h26l46 276h-118z`} fill="url(#sc-beam)" />
      </>
    ))}
  </>
);

/** The shop inside, dark until its lights come on. */
export const Inside = () => (
  <>
    <rect x="300" y="396" width="520" height="346" fill="#EFD9B4" /><rect x="300" y="396" width="520" height="346" fill="url(#sc-room)" /><path d="M300 742l34-46h452l34 46z" fill="#B98552" />
    <g stroke="#6E4724" strokeOpacity=".4" strokeWidth="2">{rep(11, (i) => <path d={`M${334 + i * 45.2} 696L${300 + i * 52} 742`} />)}</g>
    <rect x="334" y="688" width="452" height="8" fill="#8A5E38" />
    <Shelves /><Counter />
    <Form x={346} scale={0.98}><Thobe /></Form><Form x={426} scale={0.9}><Bisht /></Form><Form x={704} scale={0.94}><Abaya /></Form><Form x={778} scale={0.96}><Dress /></Form>
    <rect data-s="dark" x="300" y="396" width="520" height="346" fill="#06121E" opacity=".93" />
    <g data-s="lights" opacity="0"><Pendants /></g>
    <g data-s="motes" opacity="0">{rep(16, (i) => <circle className="mote" style={after(Number((-i * 0.7).toFixed(1)))} cx={320 + ((i * 83) % 480)} cy={560 + ((i * 47) % 150)} r={1 + (i % 3) * 0.7} fill="#FFF6DA" />)}</g>
  </>
);
