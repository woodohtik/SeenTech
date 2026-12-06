import React from 'react';

/**
 * The thobe drawn by its tailoring options (seen-thobe-tap-style-prefs-task.md,
 * phase 2): the parts that change -- sleeves and cuffs, shoulders, chest
 * pleats, the placket and its closing, the chest pocket, the collar -- on the
 * drawing's 880x1000 canvas, the shapes tried in the task's mockup. A part
 * with nothing chosen (or a shop's own option, or an old value) is drawn as
 * the thobe always was: ThobeFigureArt's output without choices is the same
 * to the character. Changes at once, without motion.
 */
const INK = 'var(--seen-ink-900, #0E2A42)';
export const ART = {
  FILL: { fill: 'var(--seen-neutral-50, #F6F7F8)' } as React.CSSProperties,
  LINE: { stroke: INK, strokeWidth: 2.4 } as React.CSSProperties,
  THIN: { stroke: INK, strokeWidth: 1.6 } as React.CSSProperties,
  DETAIL: { stroke: INK, strokeWidth: 1.2, opacity: 0.7 } as React.CSSProperties,
  FOLD: { stroke: 'var(--seen-neutral-200, #D6D9DD)', strokeWidth: 1.3 } as React.CSSProperties,
  BUTTON: { fill: 'var(--seen-surface, #FFFFFF)', stroke: INK, strokeWidth: 1.2 } as React.CSSProperties,
  NECK: { fill: 'var(--seen-wash, #EBEDEF)', stroke: 'none' } as React.CSSProperties,
  SOLID: { fill: INK, stroke: 'none' } as React.CSSProperties,
  PAD: { stroke: INK, strokeWidth: 7, opacity: 0.28 } as React.CSSProperties,
};
const { FILL, LINE, THIN, DETAIL, BUTTON, NECK, SOLID, PAD } = ART;

/** The 11 groups the thobe shows; collarPadding and cuttingType are named under it (question 8). */
export const DRAWN_OPTIONS = {
  collarType: ['classic', 'mandarin', 'mandarin2'],
  collarTip: ['square', 'round', 'angled'],
  pocketShape: ['pointed', 'square', 'round', 'flap'],
  pocketType: ['hidden', 'visible', 'none'],
  cuffStyle: ['plain', 'button', 'cufflink'],
  cuffType: ['square', 'round', 'angled'],
  jabzorShape: ['pointed', 'square', 'round'],
  closureType: ['buttons', 'zipper', 'snaps'],
  closureVisibility: ['visible', 'hidden'],
  chestStyle: ['plain', 'pleated'],
  shoulderStyle: ['plain', 'padded', 'double'],
} as const;
export type DrawnGroup = keyof typeof DRAWN_OPTIONS;
export type DrawnStyle = Partial<Record<DrawnGroup, string>>;

/** The values the thobe can show: a built-in option of a drawn group; anything else is left out. */
export function drawnStyle(values: object | null | undefined): DrawnStyle {
  const src = (values || {}) as Record<string, unknown>;
  const out: DrawnStyle = {};
  for (const [g, ids] of Object.entries(DRAWN_OPTIONS) as [DrawnGroup, readonly string[]][]) {
    const v = src[g];
    if (typeof v === 'string' && ids.includes(v)) out[g] = v;
  }
  return out;
}

const Mirror = ({ children }: { children: React.ReactNode }) => <g transform="translate(880,0) scale(-1,1)">{children}</g>;
const Both = ({ children }: { children: React.ReactNode }) => <>{children}<Mirror>{children}</Mirror></>;

// --- Sleeves and cuffs -------------------------------------------------------
const SLEEVE_FULL = 'M270,150 C204,256 124,384 58,489 L111,522 C172,452 236,376 296,310 C286,262 284,200 270,150 Z';
const SLEEVE_TO_CUFF = 'M270,150 C213,241 146,347 90,436 L151,476 C193,428 247,364 296,310 C286,262 284,200 270,150 Z';
const CUFF: Record<string, string> = {
  square: 'M90,436 L151,476 L113,526 L54,494 Z',
  round: 'M90,436 L151,476 L121.5,514.9 Q113,526 100.7,519.3 L66.3,500.7 Q54,494 61.4,482.1 Z',
  angled: 'M90,436 L151,476 L121.5,514.9 L100.7,519.3 L66.3,500.7 L61.4,482.1 Z',
};

export function ThobeSleeves({ style }: { style: DrawnStyle }) {
  if (!style.cuffStyle && !style.cuffType) {
    return (
      <>
        <g style={{ ...FILL, ...LINE }}>
          <path d="M270,150 C204,256 124,384 58,489 L111,522 C172,452 236,376 296,310 C286,262 284,200 270,150 Z" />
          <path d="M610,150 C676,256 756,384 822,489 L769,522 C708,452 644,376 584,310 C594,262 596,200 610,150 Z" />
        </g>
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
      </>
    );
  }
  const cs = style.cuffStyle ?? 'button';
  const ct = style.cuffType ?? 'square';
  // A cuffed sleeve ends at the cuff's seam: a shaped cuff must not show the sleeve's corners behind it.
  // «سادة»: no cuff, so no cuff's shape either.
  return (
    <g data-style-part="sleeve" data-cuff={cs} data-cuff-type={cs === 'plain' ? undefined : ct}>
      <Both>
        <path style={{ ...FILL, ...LINE }} d={cs === 'plain' ? SLEEVE_FULL : SLEEVE_TO_CUFF} />
        {cs === 'plain' ? (
          <path style={DETAIL} d="M66.4,475.4 L119.4,508.4" strokeDasharray="3 4" />
        ) : (
          <>
            <path style={{ ...FILL, ...LINE }} d={CUFF[ct]} />
            <path style={DETAIL} d="M94,444 L143,476" strokeDasharray="3 4" />
            {cs === 'cufflink' ? (
              <>
                <path style={DETAIL} d="M88.7,452.5 L137.7,484.5" strokeDasharray="3 4" />
                <rect style={SOLID} x="-6" y="-6" width="12" height="12" rx="2.5" transform="translate(108,494) rotate(33)" />
              </>
            ) : (
              <circle cx="112" cy="493" r="4.2" style={BUTTON} />
            )}
          </>
        )}
      </Both>
    </g>
  );
}

// --- Shoulders and chest -------------------------------------------------------
export function ThobeShoulders({ style }: { style: DrawnStyle }) {
  if (style.shoulderStyle === 'padded') {
    return <g data-style-part="shoulder" data-shoulder="padded"><Both><path style={PAD} d="M392,120 C356,131 316,143 277,159" /></Both></g>;
  }
  if (style.shoulderStyle === 'double') {
    return (
      <g data-style-part="shoulder" data-shoulder="double">
        <Both>
          <path style={DETAIL} d="M393,121 C357,132 317,143 277,159" strokeDasharray="3 4" />
          <path style={DETAIL} d="M395,133 C359,144 320,155 280,171" strokeDasharray="3 4" />
        </Both>
      </g>
    );
  }
  return null;
}

export function ThobePleats({ style }: { style: DrawnStyle }) {
  if (style.chestStyle !== 'pleated') return null;
  return <g data-style-part="chest" data-chest="pleated"><Both><path style={DETAIL} d="M406,150 V318 M415,146 V318" /></Both></g>;
}

// --- The placket and its closing ---------------------------------------------------
const JABZOR: Record<string, [string, string]> = {
  pointed: ['M427,126 L427,438 L440,458 L453,438 L453,126', 'M431.5,130 L431.5,436 L440,449 L448.5,436 L448.5,130'],
  square: ['M427,126 V452 H453 V126', 'M431.5,130 V447.5 H448.5 V130'],
  round: ['M427,126 V440 Q427,456 440,456 Q453,456 453,440 V126', 'M431.5,130 V439 Q431.5,451.5 440,451.5 Q448.5,451.5 448.5,439 V130'],
};
const BUTTON_YS = [232, 294, 356, 418];

export function ThobePlacket({ style }: { style: DrawnStyle }) {
  if (!style.jabzorShape && !style.closureType && !style.closureVisibility) {
    return (
      <>
        <path style={{ ...FILL, ...THIN }} d="M427,126 L427,438 L440,458 L453,438 L453,126" />
        <g style={DETAIL}>
          <path d="M431.5,130 L431.5,436 L440,449 L448.5,436 L448.5,130" strokeDasharray="2.5 3.5" />
          <circle cx="440" cy="232" r="4.2" style={BUTTON} />
          <circle cx="440" cy="294" r="4.2" style={BUTTON} />
          <circle cx="440" cy="356" r="4.2" style={BUTTON} />
          <circle cx="440" cy="418" r="4.2" style={BUTTON} />
        </g>
      </>
    );
  }
  const [outer, inner] = JABZOR[style.jabzorShape ?? 'pointed'];
  // «مخفي»: the placket without its buttons, zip or snaps.
  const closing = style.closureVisibility === 'hidden' ? null : (style.closureType ?? 'buttons');
  return (
    <g data-style-part="closure" data-jabzor={style.jabzorShape ?? 'pointed'} data-closing={closing ?? 'hidden'}>
      <path style={{ ...FILL, ...THIN }} d={outer} />
      <path style={DETAIL} d={inner} strokeDasharray="2.5 3.5" />
      {closing === 'zipper' && (
        <>
          <path d="M440,152 V432" style={{ stroke: INK, strokeWidth: 7, strokeDasharray: '1.6 4.4', opacity: 0.75, strokeLinecap: 'butt' }} />
          <path style={DETAIL} d="M440,152 V432" />
          <rect style={BUTTON} x="435.5" y="142" width="9" height="15" rx="3" />
        </>
      )}
      {closing === 'snaps' && BUTTON_YS.map((y) => (
        <g key={y}><circle cx="440" cy={y} r="5.4" style={BUTTON} /><circle cx="440" cy={y} r="2" style={SOLID} /></g>
      ))}
      {closing === 'buttons' && BUTTON_YS.map((y) => <circle key={y} cx="440" cy={y} r="4.2" style={BUTTON} />)}
    </g>
  );
}

// --- The chest pocket ------------------------------------------------------------
const POCKET: Record<string, string> = {
  pointed: 'M500,208 H556 V266 L528,280 L500,266 Z',
  square: 'M500,208 H556 V278 H500 Z',
  round: 'M500,208 H556 V262 Q556,278 540,278 H516 Q500,278 500,262 Z',
  flap: 'M500,208 H556 V266 L528,280 L500,266 Z',
};

export function ThobePocket({ style }: { style: DrawnStyle }) {
  if (!style.pocketShape && !style.pocketType) {
    return (
      <>
        <path style={{ ...FILL, ...THIN }} d="M500,208 H556 V266 L528,280 L500,266 Z" />
        <path style={DETAIL} d="M500,219 H556" />
      </>
    );
  }
  // «بدون جيب»: no pocket, whatever its shape.
  if (style.pocketType === 'none') return null;
  const shape = style.pocketShape ?? 'pointed';
  if (style.pocketType === 'hidden') {
    return (
      <g data-style-part="pocket" data-pocket="hidden" data-pocket-shape={shape}>
        <path style={{ ...DETAIL, opacity: 0.45 }} d={POCKET[shape]} strokeDasharray="3 4" />
        <path style={{ ...FILL, ...THIN }} d="M500,208 H556 V217 H500 Z" />
      </g>
    );
  }
  return (
    <g data-style-part="pocket" data-pocket="visible" data-pocket-shape={shape}>
      <path style={{ ...FILL, ...THIN }} d={POCKET[shape]} />
      {shape === 'flap' ? (
        <>
          <path style={{ ...FILL, ...THIN }} d="M497,205 H559 V224 L528,237 L497,224 Z" />
          <circle cx="528" cy="226" r="3.4" style={BUTTON} />
        </>
      ) : (
        <path style={DETAIL} d="M500,219 H556" />
      )}
    </g>
  );
}

// --- The collar ------------------------------------------------------------------
const CLASSIC_TIP: Record<string, string> = {
  square: 'L408,142 C400,130 394,116 392,102',
  round: 'L412.6,135.4 Q408,142 403.5,135.5 C399,128 394,115 392,102',
  angled: 'L413.7,133.8 L402.6,133.5 C398.5,126 394,115 392,102',
};

export function ThobeCollar({ style }: { style: DrawnStyle }) {
  if (!style.collarType && !style.collarTip) {
    return (
      <>
        <path style={NECK} d="M406,72 C418,60 462,60 474,72 C462,84 450,91 440,93 C430,91 418,84 406,72 Z" />
        <path style={{ ...FILL, ...LINE }} d="M396,110 C396,95 400,82 406,72 C418,84 430,91 440,93 C450,91 462,84 474,72 C480,82 484,95 484,110 C470,124 455,129 440,129 C425,129 410,124 396,110 Z" />
        <path style={THIN} d="M406,72 C418,60 462,60 474,72" />
        <path style={THIN} d="M440,93 V129" />
        <circle cx="440" cy="111" r="3.6" style={BUTTON} />
      </>
    );
  }
  const type = style.collarType ?? 'mandarin';
  const tip = style.collarTip ?? 'square';
  if (type === 'classic') {
    return (
      <g data-style-part="neck" data-collar="classic" data-collar-tip={tip}>
        <path style={NECK} d="M406,72 C418,60 462,60 474,72 C462,84 450,91 440,96 C430,91 418,84 406,72 Z" />
        <path style={FILL} d="M396,110 C396,95 400,82 406,72 C418,84 430,91 440,96 C450,91 462,84 474,72 C480,82 484,95 484,110 C470,124 455,129 440,129 C425,129 410,124 396,110 Z" />
        <path style={THIN} d="M440,96 V129" />
        <circle cx="440" cy="116" r="3.6" style={BUTTON} />
        <Both><path style={{ ...FILL, ...LINE }} d={`M406,72 C416,82 428,91 440,96 ${CLASSIC_TIP[tip]} C394,90 399,80 406,72 Z`} /></Both>
        <path style={THIN} d="M406,72 C418,60 462,60 474,72" />
      </g>
    );
  }
  // A standing collar: «حبة» one button, «حبتين» taller with two; the tip shapes its opening at the front.
  const tall = type === 'mandarin2';
  const y0 = tall ? 62 : 72, yc = tall ? 83 : 93, xl = tall ? 404 : 406, d = tip === 'square' ? 0 : 12;
  const notch = tip === 'round' ? `Q439.5,${yc} 440,${yc + d} Q440.5,${yc} 449,${yc - 1.4}`
    : tip === 'angled' ? `L440,${yc + d} L449,${yc - 1.4}` : `L440,${yc} L449,${yc - 1.4}`;
  const band = `M396,110 C${tall ? 395 : 396},${tall ? 92 : 95} ${tall ? 398 : 400},${tall ? 75 : 82} ${xl},${y0} C${xl + 12},${y0 + 12} 427,${yc - 3} 431,${yc - 1.4} ${notch} C453,${yc - 3} ${880 - xl - 12},${y0 + 12} ${880 - xl},${y0} C${tall ? 482 : 480},${tall ? 75 : 82} ${tall ? 485 : 484},${tall ? 92 : 95} 484,110 C470,124 455,129 440,129 C425,129 410,124 396,110 Z`;
  const buttons = tall ? [yc + d + (d ? 8 : 14), 119] : [(yc + d + 129) / 2];
  return (
    <g data-style-part="neck" data-collar={type} data-collar-tip={tip}>
      <path style={NECK} d={`M${xl},${y0} C${xl + 12},${y0 - 12} ${880 - xl - 12},${y0 - 12} ${880 - xl},${y0} C${880 - xl - 12},${y0 + 12} 450,${yc - 2} 440,${yc + d + 2} C430,${yc - 2} ${xl + 12},${y0 + 12} ${xl},${y0} Z`} />
      <path style={{ ...FILL, ...LINE }} d={band} />
      <path style={THIN} d={`M${xl},${y0} C${xl + 12},${y0 - 12} ${880 - xl - 12},${y0 - 12} ${880 - xl},${y0}`} />
      <path style={THIN} d={`M440,${yc + d} V129`} />
      {buttons.map((y) => <circle key={y} cx="440" cy={y} r="3.6" style={BUTTON} />)}
    </g>
  );
}
