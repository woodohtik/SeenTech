import React from 'react';
import { ART, drawnStyle, ThobeCollar, ThobePlacket, ThobePleats, ThobePocket, ThobeShoulders, ThobeSleeves } from './thobeStyleArt';

/**
 * The thobe (seen-figure-template-thobe-redesign-task.md, phase 1): a
 * technical drawing on an 880x1000 canvas -- slanted sleeves with buttoned
 * cuffs, a slight A-line body, the pointed placket with four buttons, the
 * chest pocket, the standing collar with its button, side pockets and the
 * dotted hem. One ink line, no gradient, no shadow, no filter; every colour
 * a token of design-system/tokens.css. Every view
 * uses it (the figure view, «بيانات ورسم», the printed sheet) and draws its
 * measuring lines, numbers and values over it as children, on the same
 * 880x1000 coordinates (figureGeometry.ts).
 *
 * With `styleValues` (seen-thobe-tap-style-prefs-task.md, phase 2) the collar,
 * pocket, placket, cuffs, shoulders and pleats follow the tailoring options
 * (thobeStyleArt.tsx); without them, or with none chosen, it is the same
 * drawing as before, to the character (__fixtures__/thobe-art-today.svg).
 */
const { FILL, LINE, DETAIL, FOLD } = ART;

export interface ThobeFigureArtProps {
  className?: string;
  style?: React.CSSProperties;
  /** A measurement is active: the drawing steps back a little (90%). */
  dimmed?: boolean;
  /** The customer's or the order line's tailoring options: the parts drawn as chosen. */
  styleValues?: object | null;
  /** A part of the canvas enlarged (a part's window, PART_VIEWBOX); the whole thobe without it. */
  viewBox?: string;
  children?: React.ReactNode;
}

export default function ThobeFigureArt({ className, style, dimmed = false, styleValues, viewBox = '0 0 880 1000', children }: ThobeFigureArtProps) {
  const chosen = drawnStyle(styleValues);
  return (
    <svg viewBox={viewBox} className={className} style={style} aria-hidden="true">
      <g data-thobe-art="" fill="none" strokeLinecap="round" strokeLinejoin="round"
        style={{ opacity: dimmed ? 0.9 : 1 }} className="transition-opacity duration-200 motion-reduce:transition-none">
        {/* The sleeves and cuffs (behind the body) */}
        <ThobeSleeves style={chosen} />
        {/* The body */}
        <path style={{ ...FILL, ...LINE }} d="M396,110 C356,121 310,134 270,150 C284,200 286,262 296,310 C288,500 258,760 240,930 Q440,950 640,930 C622,760 592,500 584,310 C594,262 596,200 610,150 C570,134 524,121 484,110 C470,124 455,129 440,129 C425,129 410,124 396,110 Z" />
        {/* The cloth's folds */}
        <g style={FOLD}>
          <path d="M318,352 C314,540 298,770 288,932" />
          <path d="M562,352 C566,540 582,770 592,932" />
          <path d="M404,520 C400,680 396,820 394,941" />
          <path d="M476,520 C480,680 484,820 486,941" />
          <path d="M300,318 C316,326 330,338 338,356" />
          <path d="M580,318 C564,326 550,338 542,356" />
        </g>
        {/* The hem */}
        <path style={DETAIL} d="M243,904 Q440,924 637,904" strokeDasharray="3 4" />
        {/* The side pockets */}
        <g style={DETAIL}>
          <path d="M292,524 C289,566 285,606 281,644" />
          <path d="M588,524 C591,566 595,606 599,644" />
        </g>
        <ThobeShoulders style={chosen} />
        <ThobePleats style={chosen} />
        {/* The placket */}
        <ThobePlacket style={chosen} />
        {/* The chest pocket */}
        <ThobePocket style={chosen} />
        {/* The collar */}
        <ThobeCollar style={chosen} />
      </g>
      {children}
    </svg>
  );
}
