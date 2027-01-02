import React from 'react';
import { DOOR } from './draw';

const box = { x: 300, y: 396, width: 520, height: DOOR };

/** The rolling door, and the light under it. */
export const Door = () => (
  <>
    <g data-s="leakAt"><rect data-s="leak" x="300" y="740" width="520" height="64" fill="url(#sc-spill)" opacity="0" /></g>
    <g data-s="shut">
      <rect {...box} fill="#BFCDD6" /><rect {...box} fill="url(#sc-slats)" /><rect {...box} fill="url(#sc-shutter)" />
      <rect x="300" y="722" width="520" height="20" fill="#7F95A4" /><rect x="300" y="722" width="520" height="4" fill="#DDE7ED" />
      <rect x="398" y="728" width="46" height="7" rx="3.5" fill="#4C6474" /><rect x="676" y="728" width="46" height="7" rx="3.5" fill="#4C6474" />
      <rect className="shade n6" {...box} /><ellipse data-s="blueOn" cx="560" cy="410" rx="330" ry="130" fill="url(#sc-blue)" />
    </g>
  </>
);

export const Padlock = () => (
  <g data-s="lock">
    <path data-s="shackle" d="M546 716v-12a14 14 0 0 1 28 0v12" fill="none" stroke="#E6EEF2" strokeWidth="7" strokeLinecap="round" />
    <rect x="535" y="712" width="50" height="42" rx="8" fill="#C79A3B" /><rect x="535" y="712" width="50" height="42" rx="8" fill="url(#sc-brass)" />
    <circle cx="560" cy="729" r="5" fill="#3B2A0A" /><path d="M560 731v11" stroke="#3B2A0A" strokeWidth="4.5" strokeLinecap="round" />
  </g>
);

/** The hanging plaque that says the state. Its words and width are set by sceneMotion.ts, in the middle of the flip. */
export const Plaque = () => (
  <g className="plaque">
    <path d="M500 452L560 420l60 32" stroke="#0B2338" strokeWidth="3" fill="none" /><circle cx="560" cy="420" r="5" fill="#0B2338" />
    <g data-s="flip">
      <rect data-s="plaqueShadow" x="472" y="454" width="176" height="70" rx="9" fill="#04121F" opacity=".25" />
      <rect data-s="plaqueBoard" x="470" y="449" width="180" height="70" rx="9" fill="#fff" />
      <rect data-s="plaqueFrame" x="476" y="455" width="168" height="58" rx="6" fill="none" strokeWidth="2.5" />
      <text data-s="plaqueText" x="560" y="495" textAnchor="middle" fontSize="33" fontWeight="800" />
    </g>
  </g>
);
