import React from 'react';
import { cn } from '../lib/utils';
import { RIYAL_PATHS, RIYAL_TRANSFORM } from '../shared/riyalSign';

interface CurrencySymbolProps {
  className?: string;
}

/**
 * CurrencySymbol component renders the official Seen Saudi Riyal icon.
 * It uses current font color by default and scales with text.
 */
export const CurrencySymbol: React.FC<CurrencySymbolProps> = ({ className }) => {
  return (
    <svg 
      viewBox="0 0 3000 3353" 
      fill="currentColor" 
      className={cn("inline-block h-[1.15em] w-auto align-middle shrink-0", className)}
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="geometricPrecision"
    >
      <g transform={RIYAL_TRANSFORM} stroke="none">
        {RIYAL_PATHS.map((d) => <path key={d.slice(0, 12)} d={d} />)}
      </g>
    </svg>
  );
};
