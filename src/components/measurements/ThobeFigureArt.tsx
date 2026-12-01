import React from 'react';

/**
 * The thobe (seen-figure-template-thobe-redesign-task.md, phase 1): a
 * technical drawing on an 880x1000 canvas -- slanted sleeves with buttoned
 * cuffs, a slight A-line body, the pointed placket with four buttons, the
 * chest pocket, the standing collar with its button, side pockets and the
 * dotted hem. One ink line, no gradient, no shadow, no filter; every colour
 * a token of design-system/tokens.css. Static: no part moves. Every view
 * uses it (the figure view, «بيانات ورسم», the printed sheet) and draws its
 * measuring lines, numbers and values over it as children, on the same
 * 880x1000 coordinates (figureGeometry.ts).
 */
const INK = 'var(--seen-ink-900, #0E2A42)';
const FILL: React.CSSProperties = { fill: 'var(--seen-neutral-50, #F6F7F8)' };
const LINE: React.CSSProperties = { stroke: INK, strokeWidth: 2.4 };
const THIN: React.CSSProperties = { stroke: INK, strokeWidth: 1.6 };
const DETAIL: React.CSSProperties = { stroke: INK, strokeWidth: 1.2, opacity: 0.7 };
const FOLD: React.CSSProperties = { stroke: 'var(--seen-neutral-200, #D6D9DD)', strokeWidth: 1.3 };
const BUTTON: React.CSSProperties = { fill: 'var(--seen-surface, #FFFFFF)', stroke: INK, strokeWidth: 1.2 };
const NECK: React.CSSProperties = { fill: 'var(--seen-wash, #EBEDEF)', stroke: 'none' };

export interface ThobeFigureArtProps {
  className?: string;
  style?: React.CSSProperties;
  /** A measurement is active: the drawing steps back a little (90%). */
  dimmed?: boolean;
  children?: React.ReactNode;
}

export default function ThobeFigureArt({ className, style, dimmed = false, children }: ThobeFigureArtProps) {
  return (
    <svg viewBox="0 0 880 1000" className={className} style={style} aria-hidden="true">
      <g data-thobe-art="" fill="none" strokeLinecap="round" strokeLinejoin="round"
        style={{ opacity: dimmed ? 0.9 : 1 }} className="transition-opacity duration-200 motion-reduce:transition-none">
        {/* The sleeves (behind the body) */}
        <g style={{ ...FILL, ...LINE }}>
          <path d="M270,150 C204,256 124,384 58,489 L111,522 C172,452 236,376 296,310 C286,262 284,200 270,150 Z" />
          <path d="M610,150 C676,256 756,384 822,489 L769,522 C708,452 644,376 584,310 C594,262 596,200 610,150 Z" />
        </g>
        {/* The cuffs */}
        <g style={{ ...FILL, ...LINE }}>
          <path d="M90,436 L151,476 L113,526 Q110,529 106,527 L54,494 Q51,491 53,487 Z" />
          <path d="M790,436 L729,476 L767,526 Q770,529 774,527 L826,494 Q829,491 827,487 Z" />
        </g>
        <g style={DETAIL}>
          <path d="M94,444 L143,476" strokeDasharray="3 4" />
          <path d="M786,444 L737,476" strokeDasharray="3 4" />
          <circle cx="112" cy="493" r="4.2" style={BUTTON} />
          <circle cx="768" cy="493" r="4.2" style={BUTTON} />
        </g>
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
        {/* The placket */}
        <path style={{ ...FILL, ...THIN }} d="M427,126 L427,438 L440,458 L453,438 L453,126" />
        <g style={DETAIL}>
          <path d="M431.5,130 L431.5,436 L440,449 L448.5,436 L448.5,130" strokeDasharray="2.5 3.5" />
          <circle cx="440" cy="232" r="4.2" style={BUTTON} />
          <circle cx="440" cy="294" r="4.2" style={BUTTON} />
          <circle cx="440" cy="356" r="4.2" style={BUTTON} />
          <circle cx="440" cy="418" r="4.2" style={BUTTON} />
        </g>
        {/* The chest pocket */}
        <path style={{ ...FILL, ...THIN }} d="M500,208 H556 V266 L528,280 L500,266 Z" />
        <path style={DETAIL} d="M500,219 H556" />
        {/* The collar */}
        <path style={NECK} d="M406,72 C418,60 462,60 474,72 C462,84 450,91 440,93 C430,91 418,84 406,72 Z" />
        <path style={{ ...FILL, ...LINE }} d="M396,110 C396,95 400,82 406,72 C418,84 430,91 440,93 C450,91 462,84 474,72 C480,82 484,95 484,110 C470,124 455,129 440,129 C425,129 410,124 396,110 Z" />
        <path style={THIN} d="M406,72 C418,60 462,60 474,72" />
        <path style={THIN} d="M440,93 V129" />
        <circle cx="440" cy="111" r="3.6" style={BUTTON} />
      </g>
      {children}
    </svg>
  );
}
