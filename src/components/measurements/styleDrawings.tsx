import React from 'react';
import type { StyleOption } from '../../constants/styleOptions';

/**
 * A drawing for every built-in tailoring option (seen-measurement-templates-task.md,
 * phase 5): simple line art in the current colour (so it follows the theme and
 * the selected button's white), 40x40. A shop's own option shows its picture;
 * without one, nothing: it shows by its name.
 */
type Art = React.ReactNode;

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const dash = { strokeDasharray: '3 3' };
const dot = (cx: number, cy: number, r = 1.8) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />;

// Collar band shared by the collar drawings.
const neck = <path d="M8 26 Q20 32 32 26" />;

const DRAWINGS: Record<string, Record<string, Art>> = {
  collarType: {
    classic: <>{neck}<path d="M8 26 L12 14 L20 22 L28 14 L32 26" /></>,
    mandarin: <>{neck}<path d="M9 26 L9 18 Q20 22 31 18 L31 26" /></>,
    mandarin2: <>{neck}<path d="M9 26 L9 14 Q20 18 31 14 L31 26" /><path d="M9 20 Q20 24 31 20" /></>,
  },
  collarTip: {
    square: <><path d="M8 12 L20 22 L20 30 L8 30 Z" /><path d="M32 12 L20 22" /></>,
    round: <><path d="M8 12 L20 22 L20 26 Q20 30 14 30 Q8 30 8 26 Z" /><path d="M32 12 L20 22" /></>,
    angled: <><path d="M8 12 L20 22 L14 32 Z" /><path d="M32 12 L20 22" /></>,
  },
  collarPadding: {
    hard: <><path d="M8 26 L8 16 Q20 20 32 16 L32 26 Q20 30 8 26 Z" /><path d="M11 23 L29 23" strokeWidth={4} /></>,
    soft: <><path d="M8 26 L8 16 Q20 20 32 16 L32 26 Q20 30 8 26 Z" /><path d="M11 23 L29 23" {...dash} /></>,
  },
  pocketShape: {
    pointed: <path d="M10 8 L30 8 L30 26 L20 33 L10 26 Z" />,
    square: <path d="M10 8 L30 8 L30 32 L10 32 Z" />,
    round: <path d="M10 8 L30 8 L30 24 Q30 32 20 32 Q10 32 10 24 Z" />,
    flap: <><path d="M10 8 L30 8 L30 32 L10 32 Z" /><path d="M10 8 L10 16 L20 20 L30 16 L30 8" /></>,
  },
  pocketType: {
    hidden: <><path d="M6 6 L34 6 L34 34 L6 34 Z" opacity={0.4} /><path d="M12 16 L28 16" {...dash} /></>,
    visible: <><path d="M6 6 L34 6 L34 34 L6 34 Z" opacity={0.4} /><path d="M12 14 L28 14 L28 28 Q20 32 12 28 Z" /></>,
    none: <><path d="M6 6 L34 6 L34 34 L6 34 Z" opacity={0.4} /><path d="M12 28 L28 12" /></>,
  },
  cuffStyle: {
    plain: <><path d="M8 10 L32 10 L32 30 L8 30 Z" /><path d="M8 18 L32 18" /></>,
    button: <><path d="M8 10 L32 10 L32 30 L8 30 Z" /><path d="M8 18 L32 18" />{dot(26, 24, 2.4)}</>,
    cufflink: <><path d="M8 10 L32 10 L32 30 L8 30 Z" /><path d="M8 18 L32 18" /><path d="M22 24 L30 24" /><circle cx="22" cy="24" r="2.5" /><circle cx="30" cy="24" r="2.5" /></>,
  },
  cuffType: {
    square: <><path d="M10 6 L10 34 L30 34 L30 6" /><path d="M10 22 L30 22" /></>,
    round: <><path d="M10 6 L10 28 Q10 34 16 34 L24 34 Q30 34 30 28 L30 6" /><path d="M10 22 L30 22" /></>,
    angled: <><path d="M10 6 L10 30 L14 34 L26 34 L30 30 L30 6" /><path d="M10 22 L30 22" /></>,
  },
  jabzorShape: {
    pointed: <><path d="M15 4 L15 28 L20 35 L25 28 L25 4" />{dot(20, 12)}{dot(20, 22)}</>,
    square: <><path d="M15 4 L15 34 L25 34 L25 4" />{dot(20, 12)}{dot(20, 22)}</>,
    round: <><path d="M15 4 L15 29 Q15 34 20 34 Q25 34 25 29 L25 4" />{dot(20, 12)}{dot(20, 22)}</>,
  },
  closureType: {
    buttons: <><path d="M20 4 L20 36" opacity={0.4} /><circle cx="20" cy="10" r="3" /><circle cx="20" cy="20" r="3" /><circle cx="20" cy="30" r="3" /></>,
    zipper: <><path d="M20 4 L20 36" opacity={0.4} /><path d="M16 8 L24 11 L16 14 L24 17 L16 20 L24 23 L16 26 L24 29 L16 32" /></>,
    snaps: <><path d="M20 4 L20 36" opacity={0.4} /><circle cx="20" cy="11" r="4" />{dot(20, 11, 1.5)}<circle cx="20" cy="27" r="4" />{dot(20, 27, 1.5)}</>,
  },
  closureVisibility: {
    visible: <><path d="M13 4 L13 36 L27 36 L27 4" />{dot(20, 11, 2.2)}{dot(20, 20, 2.2)}{dot(20, 29, 2.2)}</>,
    hidden: <><path d="M13 4 L13 36 L27 36 L27 4" /><path d="M20 8 L20 32" {...dash} /></>,
  },
  chestStyle: {
    plain: <path d="M8 6 L32 6 L32 34 L8 34 Z" />,
    pleated: <><path d="M8 6 L32 6 L32 34 L8 34 Z" /><path d="M15 6 L15 34" /><path d="M20 6 L20 34" /><path d="M25 6 L25 34" /></>,
  },
  shoulderStyle: {
    plain: <path d="M4 28 L12 12 L28 12 L36 28" />,
    padded: <><path d="M4 28 L12 12 L28 12 L36 28" /><path d="M8 20 Q12 13 16 13" strokeWidth={4} /><path d="M32 20 Q28 13 24 13" strokeWidth={4} /></>,
    double: <><path d="M4 28 L12 12 L28 12 L36 28" /><path d="M7 28 L14 16 L26 16 L33 28" /></>,
  },
  // The thobe's neckline tells the cuts apart.
  cuttingType: {
    saudi: <><path d="M10 10 L16 6 L24 6 L30 10 L30 36 L10 36 Z" /><path d="M16 6 L16 3 L24 3 L24 6" /><path d="M20 6 L20 18" /></>,
    kuwaiti: <><path d="M10 10 L16 6 L24 6 L30 10 L30 36 L10 36 Z" /><path d="M16 6 Q20 10 24 6" /><path d="M20 8 L20 16" /></>,
    omani: <><path d="M10 10 L16 6 L24 6 L30 10 L30 36 L10 36 Z" /><path d="M16 6 Q20 11 24 6" /><path d="M21 9 L23 18" />{dot(23, 19, 2)}</>,
    emirati: <><path d="M10 10 L16 6 L24 6 L30 10 L30 36 L10 36 Z" /><path d="M16 6 Q20 11 24 6" /><path d="M21 9 L22 26" />{dot(22, 27, 2)}</>,
  },
};

/** Whether a built-in option has its drawing (every one does; checked by the tests). */
export function hasStyleDrawing(group: string, option: string): boolean {
  return !!DRAWINGS[group]?.[option];
}

export function StyleDrawing({ group, option, size = 32, className }: {
  group: string;
  option: Pick<StyleOption, 'id' | 'imageUrl'>;
  size?: number;
  className?: string;
}) {
  if (option.imageUrl) {
    return <img src={option.imageUrl} alt="" width={size} height={size} loading="lazy" className={`object-cover rounded-md ${className ?? ''}`} style={{ width: size, height: size }} />;
  }
  // The shop's own option without a picture, or an old value: by its name only (the task, phase 5 item 4).
  const art = DRAWINGS[group]?.[option.id];
  if (!art) return null;
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true" className={className} {...S}>
      {art}
    </svg>
  );
}
