import type React from 'react';

/**
 * The pattern behind Salem's messages (seen-assistant-salem-chat-task.md, item 1): Seen's
 * tailoring drawings -- scissors, a spool, a tape measure, a button, a needle, a thobe, a
 * hanger, a pin -- in a 240px square that repeats. The shapes are the founder's
 * docs/tasks/reference/seen-salem-wall-light.svg and -dark.svg (the same drawing, a brown
 * stroke at 13% on the light chat, white at 6% on the dark one), kept here inline so the
 * chat needs no extra request.
 */
const SHAPES =
  '<g transform="translate(22,24) rotate(-20)"><circle cx="6" cy="22" r="5"/><circle cx="20" cy="22" r="5"/><path d="M9 18 22 0M17 18 4 0"/></g>' +
  '<g transform="translate(120,18)"><path d="M0 0h22M0 26h22"/><rect x="3" y="2" width="16" height="22" rx="2"/><path d="M4 8l14 3M4 14l14 3M4 20l14-2"/></g>' +
  '<g transform="translate(180,70)"><path d="M0 0c20-10 40 10 30 30s-30 10-20 30"/><path d="M4 -2v5M14 -3v5M24 2l-4 4M30 12l-5 2"/></g>' +
  '<g transform="translate(70,90)"><circle cx="10" cy="10" r="10"/><circle cx="7" cy="7" r="1.4"/><circle cx="13" cy="7" r="1.4"/><circle cx="7" cy="13" r="1.4"/><circle cx="13" cy="13" r="1.4"/></g>' +
  '<g transform="translate(20,150) rotate(35)"><path d="M0 0h34l4 2-4 2H0z"/><path d="M4 2c-14 6-6 20 8 14"/></g>' +
  '<g transform="translate(130,140)"><path d="M10 0h14l4 4 10 6-4 10-6-3v33H6V17l-6 3-4-10 10-6z"/><path d="M17 0v16M14 6h6"/></g>' +
  '<g transform="translate(70,190)"><path d="M20 6a4 4 0 1 1 4 4v4L44 26H-4L20 14"/></g>' +
  '<path d="M100 60l6 0M112 60h6M124 60h6"/><path d="M200 200h6M212 200h6M224 200h6"/>' +
  '<g transform="translate(205,150)"><circle cx="0" cy="0" r="4"/><path d="M3 3l14 14"/></g>';

export const WALL_SIZE_PX = 240;

function wall(stroke: string, opacity: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WALL_SIZE_PX}" height="${WALL_SIZE_PX}" viewBox="0 0 240 240">` +
    `<g fill="none" stroke="${stroke}" stroke-opacity="${opacity}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${SHAPES}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export const WALL_LIGHT = wall('#5B4A33', 0.13);
export const WALL_DARK = wall('#FFFFFF', 0.06);

/** Set on the element that carries data-salem-wall; salem.css picks the light or dark one. */
export const wallpaperStyle = {
  '--sc-wall-light': WALL_LIGHT,
  '--sc-wall-dark': WALL_DARK,
} as React.CSSProperties;
