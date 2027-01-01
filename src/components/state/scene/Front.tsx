import React from 'react';
import { after, BRAND, each, rep } from './draw';

/** The shop's own wall: the cornice, the two stone pillars. */
export const Facade = () => (
  <>
    <path d="M212 190h696v-22h-60v-16h-90v-16H362v16h-90v16h-60z" fill="#E9EEF1" /><path d="M212 190h696v-22h-60v-16h-90v-16H362v16h-90v16h-60z" fill="url(#sc-wallTop)" />
    {rep(9, (i) => <path d={`M${404 + i * 38} 178l10-20 10 20z`} fill="#C5D2DA" />)}
    <rect x="230" y="190" width="660" height="554" fill="#F4F6F7" /><rect x="230" y="190" width="660" height="554" fill="url(#sc-wall)" />
    <rect x="208" y="188" width="704" height="14" rx="2" fill="#DCE4E9" /><rect x="208" y="200" width="704" height="5" fill="#0B2338" opacity=".16" />
    {each([230, 850], (x) => (
      <>
        <rect x={x} y="205" width="40" height="539" fill="#E3E9EC" />
        {rep(13, (i) => <path d={`M${x} ${246 + i * 40}h40M${x + (i % 2 ? 14 : 26)} ${206 + i * 40}v40`} stroke="#0B2338" strokeOpacity=".13" strokeWidth="2" />)}
        <rect x={x - 5} y="712" width="50" height="32" fill="#CBD6DD" />
      </>
    ))}
    <rect x="270" y="205" width="10" height="539" fill="#0B2338" opacity=".08" />
  </>
);

/** The pavement, the kerb and the street. */
export const Ground = () => (
  <>
    <rect x="-900" y="742" width="3300" height="72" fill="#D9E1E6" />
    <g stroke="#0B2338" strokeOpacity=".13" strokeWidth="2">
      <path d="M-900 762H2400M-900 786H2400" />
      {rep(64, (i) => { const x = -924 + i * 52; return <path d={`M${560 + (x - 560) * 0.94} 742L${560 + (x - 560) * 1.1} 814`} />; })}
    </g>
    <rect x="-900" y="812" width="3300" height="6" fill="#F3F6F8" />
    {rep(70, (i) => <rect x={-924 + i * 48} y="818" width="48" height="16" fill={i % 2 ? '#F0F3F5' : '#33566F'} />)}
    <rect x="-900" y="834" width="3300" height="700" fill="#4B5F6E" /><rect x="-900" y="834" width="3300" height="12" fill="#0B2338" opacity=".25" />
    {rep(26, (i) => <rect x={-930 + i * 130} y="880" width="72" height="7" rx="2" fill="#DDE5EA" opacity=".8" />)}
  </>
);

const STRIPES = 14;
export const Awning = () => {
  const stripe = (i: number) => {
    const a = 284 + i * (552 / STRIPES), b = a + 552 / STRIPES, c = 258 + i * (604 / STRIPES), d = c + 604 / STRIPES;
    return { top: `M${a} 334H${b}L${d} 394H${c}z`, hem: `M${c} 393H${d}V410a${(d - c) / 2} 12 0 0 1 ${-(d - c)} 0z`, fill: i % 2 ? '#FFFFFF' : BRAND };
  };
  return (
    <>
      <path d="M276 412h568l-14 44H290z" fill="url(#sc-cast)" />
      {rep(STRIPES, (i) => <path d={stripe(i).top} fill={stripe(i).fill} />)}
      <path d="M284 334H836L862 394H258z" fill="url(#sc-awning)" />
      {rep(STRIPES, (i) => <g className="val" style={after(-i * 0.23)}><path d={stripe(i).hem} fill={stripe(i).fill} /><path className="shade n6" d={stripe(i).hem} /></g>)}
      <rect x="258" y="392" width="604" height="3" fill="#0B2338" opacity=".22" /><path className="shade n6" d="M284 334H836L862 394H258V394z" /><rect x="280" y="328" width="560" height="9" rx="3" fill="#10293D" />
    </>
  );
};

const LAMPS = [400, 560, 720];
export const SignLamps = () => <>{each(LAMPS, (x) => <><path d={`M${x} 204v10q0 12 0 14`} stroke="#10293D" strokeWidth="4" fill="none" /><path d={`M${x - 14} 236q0-12 14-12t14 12z`} fill="#10293D" /></>)}</>;
/** What the lamps of the sign and of the street throw, at night. */
export const LampLight = () => (
  <g data-s="lampLight" className="fade">
    {each(LAMPS, (x) => <path d={`M${x - 12} 236h24l42 88h-108z`} fill="url(#sc-cone)" />)}
    <path d="M160 358h28l130 402H30z" fill="url(#sc-cone)" /><ellipse cx="174" cy="768" rx="170" ry="28" fill="url(#sc-pool)" /><circle cx="174" cy="338" r="70" fill="url(#sc-pool)" />
  </g>
);

export const StreetLamp = () => (
  <g>
    <path d="M118 760V330" stroke="#10293D" strokeWidth="9" /><path d="M104 762h28l-6-34h-16z" fill="#10293D" /><path d="M118 340q0-34 34-34h20" stroke="#10293D" strokeWidth="6" fill="none" />
    <path d="M160 308h28l8 12h-44z" fill="#10293D" /><path d="M156 320h36l-6 34h-24z" fill="#FFF0C6" /><path d="M158 354h32v5h-32z" fill="#10293D" />
  </g>
);
