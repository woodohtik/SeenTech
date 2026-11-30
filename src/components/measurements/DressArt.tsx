import React from 'react';
import { WOMENS_MEASUREMENT_FIELDS } from '../../constants/measurementFields';

/**
 * The dress drawing (viewBox 0 0 100 100), moved as it was out of
 * WomensMeasurementSelector's DressFigure (seen-measurement-templates-task.md,
 * phase 4b: the figure view draws on the same dress). Paths only; each view
 * draws its numbers over it.
 */
export default function DressArt() {
  return (
    <>
      <path
        d="M42,4 Q50,9 58,4 L70,10 L86,44 L80,47 L68,24 L66,40 Q64,46 68,52 L82,98 L18,98 L32,52 Q36,46 34,40 L32,24 L20,47 L14,44 L30,10 Z"
        fill="var(--surface-muted, #f1f3f5)" stroke="currentColor" strokeWidth="0.8" strokeLinejoin="round"
      />
      <path d="M34,40 Q50,44 66,40" fill="none" stroke="currentColor" strokeWidth="0.5" strokeDasharray="1.5,1.5" />
    </>
  );
}

/** Where a list key's number sits on the dress (0-100). */
export const DRESS_AT = Object.fromEntries(WOMENS_MEASUREMENT_FIELDS.map((f) => [f.key, f.at])) as Record<string, { x: number; y: number }>;
