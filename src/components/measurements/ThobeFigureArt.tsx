import React from 'react';
import { motion } from 'motion/react';
import type { MeasurementZone } from '../../constants/measurementFields';

/**
 * The thobe drawing (400x800): the body, the placket, the pockets and one
 * pressable zone per part. Moved as it was out of ThobeMeasurementSelector
 * (seen-measurement-templates-task.md, phase 4b: the figure view uses the
 * same drawing, not a second one); each view passes how a zone looks and
 * acts, and draws its numbers and values over it as children.
 */
export interface ThobeFigureArtProps {
  className?: string;
  /** A field is active: the rest of the drawing steps back. */
  dim: boolean;
  zoneProps: (zone: MeasurementZone) => Record<string, unknown>;
  isOn: (zone: MeasurementZone) => boolean;
  zoneFill: (zone: MeasurementZone) => string;
  zoneStroke: (zone: MeasurementZone, idle?: string) => string;
  highlightColor: string;
  children?: React.ReactNode;
}

export default function ThobeFigureArt({ className, dim, zoneProps, isOn, zoneFill, zoneStroke, highlightColor, children }: ThobeFigureArtProps) {
  return (
    <svg viewBox="0 0 400 800" className={className}>
      <defs>
        <linearGradient id="thobeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f8fafc" />
        </linearGradient>
        
        <linearGradient id="collarGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#e2e8f0" />
        </linearGradient>

        <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="8" stdDeviation="12" floodOpacity="0.06" />
        </filter>
      </defs>

      {/* Base Thobe Body */}
      <motion.path
        d="M200,80 C180,80 160,90 140,105 C120,130 90,170 70,210 L30,480 L80,500 L95,330 C95,330 75,500 50,750 C120,770 280,770 350,750 C325,500 305,330 305,330 L320,500 L370,480 L330,210 C310,170 280,130 260,105 C240,90 220,80 200,80 Z"
        fill="url(#thobeGradient)"
        stroke="#e2e8f0"
        strokeWidth="1"
        animate={{ 
          opacity: dim ? 0.7 : 1,
        }}
        transition={{ duration: 0.4 }}
      />

      {/* Detailed Placket (Front Opening) */}
      <motion.g animate={{ opacity: dim ? 0.4 : 1 }}>
        <path
          d="M195,110 L195,350 C195,355 197,358 200,358 C203,358 205,355 205,350 L205,110 Z"
          fill="#ffffff"
          stroke="#cbd5e1"
          strokeWidth="0.5"
        />
        {/* Buttons */}
        {[140, 185, 230, 275, 320].map((y) => (
          <g key={y}>
            <circle cx="200" cy={y} r="3.5" fill="#f8fafc" stroke="#94a3b8" strokeWidth="0.5" />
            <circle cx="200" cy={y} r="1" fill="#64748b" fillOpacity="0.2" />
          </g>
        ))}
        {/* Placket Stitching */}
        <path d="M197,115 L197,345 M203,115 L203,345" stroke="#cbd5e1" strokeWidth="0.3" strokeDasharray="1,1" fill="none" />
      </motion.g>

      {/* Side Pockets (Subtle) */}
      <motion.g animate={{ opacity: dim ? 0.4 : 1 }}>
        <path d="M85,400 L85,480" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="2,2" />
        <path d="M315,400 L315,480" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="2,2" />
      </motion.g>

      {/* Interactive areas: one per zone. They are reached by pointer; the
          keyboard goes through the fields themselves, in list order. */}

      {/* Shoulders */}
      <motion.path
        {...zoneProps('shoulder')}
        d="M140,105 C160,90 240,90 260,105 L280,140 L120,140 Z"
        fill={zoneFill('shoulder')}
        stroke={zoneStroke('shoulder', 'transparent')}
        strokeWidth="3"
      />

      {/* Collar / neck: both neck widths */}
      <motion.g {...zoneProps('neck')}>
        <path
          d="M165,80 C185,95 215,95 235,80 L235,110 C215,125 185,125 165,110 Z"
          fill={isOn('neck') ? highlightColor : 'url(#collarGradient)'}
          stroke={zoneStroke('neck')}
          strokeWidth={isOn('neck') ? "3" : "1.5"}
        />
        <circle cx="200" cy="85" r="3" fill={isOn('neck') ? '#fff' : '#64748b'} />
      </motion.g>

      {/* Chest */}
      <motion.path
        {...zoneProps('chest')}
        d="M85,190 L315,190 L325,310 L75,310 Z"
        fill={zoneFill('chest')}
        stroke={zoneStroke('chest', 'transparent')}
        strokeWidth="3"
      />

      {/* Waist */}
      <motion.path
        {...zoneProps('waist')}
        d="M93,350 L307,350 L311,410 L89,410 Z"
        fill={zoneFill('waist')}
        stroke={zoneStroke('waist', 'transparent')}
        strokeWidth="3"
      />

      {/* Bottom width */}
      <motion.path
        {...zoneProps('bottomWidth')}
        d="M57,670 L343,670 L348,728 L52,728 Z"
        fill={zoneFill('bottomWidth')}
        stroke={zoneStroke('bottomWidth', 'transparent')}
        strokeWidth="3"
      />

      {/* Bottom hem */}
      <motion.path
        {...zoneProps('bottomHem')}
        d="M52,734 L348,734 L350,750 C280,770 120,770 50,750 Z"
        fill={zoneFill('bottomHem')}
        stroke={zoneStroke('bottomHem', '#cbd5e1')}
        strokeWidth={isOn('bottomHem') ? "3" : "0.5"}
        strokeDasharray={isOn('bottomHem') ? "none" : "3,2"}
      />

      {/* Sleeves: both sleeve lengths */}
      <motion.g {...zoneProps('sleeve')}>
        <path
          d="M70,180 L10,480 L60,500 L90,210 Z"
          fill={zoneFill('sleeve')}
          stroke={zoneStroke('sleeve')}
          strokeWidth={isOn('sleeve') ? "3" : "0.5"}
          strokeDasharray={isOn('sleeve') ? "none" : "4,2"}
        />
        <path
          d="M330,180 L390,480 L340,500 L310,210 Z"
          fill={zoneFill('sleeve')}
          stroke={zoneStroke('sleeve')}
          strokeWidth={isOn('sleeve') ? "3" : "0.5"}
          strokeDasharray={isOn('sleeve') ? "none" : "4,2"}
        />
      </motion.g>

      {/* Upper sleeve width */}
      <motion.g {...zoneProps('sleeveTop')}>
        <path d="M62,215 L92,228 L88,262 L55,250 Z" fill={zoneFill('sleeveTop')} stroke={zoneStroke('sleeveTop')} strokeWidth={isOn('sleeveTop') ? "3" : "1"} />
        <path d="M338,215 L308,228 L312,262 L345,250 Z" fill={zoneFill('sleeveTop')} stroke={zoneStroke('sleeveTop')} strokeWidth={isOn('sleeveTop') ? "3" : "1"} />
      </motion.g>

      {/* Cuff: sleeve hem and cuff length */}
      <motion.g {...zoneProps('cuff')}>
        <path d="M18,440 L66,458 L60,500 L10,480 Z" fill={zoneFill('cuff')} stroke={zoneStroke('cuff')} strokeWidth={isOn('cuff') ? "3" : "1"} />
        <path d="M382,440 L334,458 L340,500 L390,480 Z" fill={zoneFill('cuff')} stroke={zoneStroke('cuff')} strokeWidth={isOn('cuff') ? "3" : "1"} />
      </motion.g>

      {/* Cuff width: the open end of the cuff */}
      <motion.g {...zoneProps('cuffWidth')}>
        <path d="M10,480 L60,500" stroke={zoneStroke('cuffWidth')} strokeWidth={isOn('cuffWidth') ? "7" : "3"} strokeLinecap="round" fill="none" />
        <path d="M390,480 L340,500" stroke={zoneStroke('cuffWidth')} strokeWidth={isOn('cuffWidth') ? "7" : "3"} strokeLinecap="round" fill="none" />
        {/* Wider transparent hit area */}
        <path d="M10,480 L60,500 M390,480 L340,500" stroke="transparent" strokeWidth="16" fill="none" />
      </motion.g>

      {/* Mid-sleeve width: a band across the middle of each sleeve, between its top and the wrist */}
      <motion.g {...zoneProps('midSleeve')}>
        <path d="M38,340 L77,340 L73,372 L32,370 Z" fill={zoneFill('midSleeve')} stroke={zoneStroke('midSleeve')} strokeWidth={isOn('midSleeve') ? "3" : "1"} />
        <path d="M362,340 L323,340 L327,372 L368,370 Z" fill={zoneFill('midSleeve')} stroke={zoneStroke('midSleeve')} strokeWidth={isOn('midSleeve') ? "3" : "1"} />
      </motion.g>

      {/* Wrist width */}
      <motion.g {...zoneProps('wrist')}>
        <circle cx="35" cy="520" r="12" fill={zoneFill('wrist')} stroke={zoneStroke('wrist')} strokeWidth={isOn('wrist') ? "3" : "1"} />
        <circle cx="365" cy="520" r="12" fill={zoneFill('wrist')} stroke={zoneStroke('wrist')} strokeWidth={isOn('wrist') ? "3" : "1"} />
      </motion.g>

      {/* Length line */}
      <motion.g {...zoneProps('length')}>
        <line
          x1="200" y1="60" x2="200" y2="760"
          stroke={zoneStroke('length')}
          strokeWidth={isOn('length') ? "6" : "1"}
          strokeDasharray={isOn('length') ? "none" : "10,5"}
        />
        <path d="M190,70 L200,60 L210,70 M190,750 L200,760 L210,750" fill="none" stroke={zoneStroke('length')} strokeWidth="2" />
        {/* Wider transparent hit area */}
        <line x1="200" y1="430" x2="200" y2="660" stroke="transparent" strokeWidth="18" />
      </motion.g>

      {children}
    </svg>
  );
}
