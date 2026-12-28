import type React from 'react';

/**
 * The pattern behind Salem's messages (seen-salem-employee-task.md, phase 2, item 5): the founder's
 * docs/tasks/reference/seen-salem-wall2-light.svg and -dark.svg -- 34 of Seen's own drawings (scissors,
 * a spool, a tape measure, a thobe, a hanger...) in a 420px square that repeats; a brown stroke at 17% on
 * the light chat, white at 7% on the dark one. Two files under public/, without the files' metadata, so
 * they load with the chat and add nothing to the app's bundle.
 */
export const WALL_SIZE_PX = 420;
export const WALL_LIGHT_URL = '/assets/salem/wall-light.v1.svg';
export const WALL_DARK_URL = '/assets/salem/wall-dark.v1.svg';

/** Set on the element that carries data-salem-wall; salem.css picks the light or dark one. */
export const wallpaperStyle = {
  '--sc-wall-light': `url("${WALL_LIGHT_URL}")`,
  '--sc-wall-dark': `url("${WALL_DARK_URL}")`,
  '--sc-wall-size': `${WALL_SIZE_PX}px`,
} as React.CSSProperties;
