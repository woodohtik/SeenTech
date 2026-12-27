import React from 'react';
import { seenIconRegistry, type SeenIconName } from './seenIcons';
import {
  Home,
  Monitor,
  UserCircle,
  ShoppingBag,
  Package,
  Briefcase,
  BarChart3,
  Settings,
  LayoutDashboard,
  Users,
  Store,
  FileText,
  MapPin,
  Palette,
  Printer,
  Bell,
  MessageSquare,
  Shield,
  ShieldCheck,
  CreditCard,
  Database,
  Scissors,
  Calendar,
  Layers,
  Hash,
  UserPlus,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';

// Central name -> lucide component registry (seen-icon-replacement-task.md
// Phase 2). Call sites reference icons by name instead of importing from
// lucide-react directly, so swapping icon libraries later is a change to
// this one file instead of every consumer. Add new icons here as call sites
// migrate -- there's no need to register the whole lucide set up front.
const ICONS = {
  home: Home,
  monitor: Monitor,
  'user-circle': UserCircle,
  'shopping-bag': ShoppingBag,
  package: Package,
  briefcase: Briefcase,
  'bar-chart-3': BarChart3,
  settings: Settings,
  'layout-dashboard': LayoutDashboard,
  users: Users,
  store: Store,
  'file-text': FileText,
  'map-pin': MapPin,
  palette: Palette,
  printer: Printer,
  bell: Bell,
  'message-square': MessageSquare,
  shield: Shield,
  'shield-check': ShieldCheck,
  'credit-card': CreditCard,
  database: Database,
  scissors: Scissors,
  calendar: Calendar,
  layers: Layers,
  hash: Hash,
  'user-plus': UserPlus,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS | SeenIconName;

export interface IconProps extends Omit<LucideProps, 'ref'> {
  name: IconName;
}

// سين v5.1 (seen-design-system-v5.1-task.md بند 4): يحقن نص SVG خام من
// seenIconRegistry مباشرة في الصفحة، بعد استبدال width/height الثابتة في
// الملف الأصلي بالمقاس المطلوب -- stroke="currentColor" موجود سلفاً بكل
// ملف، فيرث لون النص المحيط تلقائياً (رمادي 600 للعادي، أزرق 600 للنشط،
// بحسب DESIGN.md §8)، بلا أي حاجة لتمرير prop لون صريح من كل نقطة استخدام.
//
// seen-own-icons-task.md (plan step 1): hidden from a screen reader unless it is given a name
// (`aria-label`, then it is an image of that name), and its size is fixed: it never shrinks in a row.
function SeenSvgIcon({ raw, size, strokeWidth, className, style, label }: {
  raw: string; size: string | number; strokeWidth?: string | number; className?: string; style?: React.CSSProperties; label?: string;
}) {
  let sized = raw
    .replace(/width="[^"]*"/, `width="${size}"`)
    .replace(/height="[^"]*"/, `height="${size}"`);
  if (strokeWidth != null) sized = sized.replace(/stroke-width="[^"]*"/, `stroke-width="${strokeWidth}"`);
  const named = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  return (
    <span
      {...named}
      data-icon
      className={className}
      style={{ display: 'inline-flex', flexShrink: 0, width: size, height: size, ...style }}
      dangerouslySetInnerHTML={{ __html: sized }}
    />
  );
}

// size/strokeWidth defaults match lucide's own defaults and the sidebar's
// pre-existing convention -- the point is every future call site gets the
// same values by construction instead of picking its own. Falls through to
// seenIconRegistry (design-system/icons/) for any name not in the lucide
// ICONS map above, so one <Icon name="..."/> call site works for both
// sources without the caller needing to know which library an icon came
// from.
//
// seen-own-icons-task.md: a name drawn in design-system/icons wins over lucide's of the same name
// (printer, credit-card, package, scissors) -- the shop's own set first.
export function Icon({ name, size = 20, strokeWidth = 2, className, style, ...props }: IconProps) {
  const raw = seenIconRegistry[name as string];
  const label = props['aria-label'];
  if (raw) {
    return <SeenSvgIcon raw={raw} size={size} strokeWidth={strokeWidth === 2 ? undefined : strokeWidth} className={className} style={style} label={label} />;
  }
  const Component = (ICONS as Record<string, LucideIcon>)[name as string];
  if (Component) {
    return <Component size={size} strokeWidth={strokeWidth} className={className} style={style} aria-hidden={label ? undefined : true} {...props} />;
  }
  if (process.env.NODE_ENV !== 'production') {
    console.warn(`[Icon] Unknown icon name: "${name}"`);
  }
  return null;
}
