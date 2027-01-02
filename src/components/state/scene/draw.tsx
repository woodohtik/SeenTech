import React, { Fragment } from 'react';

/** n copies of a drawing, each from its number. */
export const rep = (n: number, f: (i: number) => React.ReactNode) => Array.from({ length: n }, (_, i) => <Fragment key={i}>{f(i)}</Fragment>);
export const each = <T,>(list: readonly T[], f: (v: T, i: number) => React.ReactNode) => list.map((v, i) => <Fragment key={i}>{f(v, i)}</Fragment>);
/** The mockup's own numbers, so the stars and the buildings are where it has them. */
let seed = 7;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const after = (s: number): React.CSSProperties => ({ animationDelay: `${s}s` });

export const INK = '#0E2A42';
export const BRAND = '#0F6E96';
/** The door's height: it opens by moving up this much. */
export const DOOR = 346;
