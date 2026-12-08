import React from 'react';
import { ExternalLink } from 'lucide-react';
import { cn } from '../lib/utils';
import { useBranding } from '../contexts/BrandingContext';
import { useTranslation } from 'react-i18next';

/**
 * «يعمل بنظام سين»: the name and the link from the platform's settings (BrandingContext), in the page's own
 * direction -- it was forced left-to-right, which read «سين يعمل بنظام» on an Arabic page, on a link to nowhere
 * (seen-home-order-login-polish-task.md, phase 5).
 */

interface BrandingProps {
  className?: string;
  light?: boolean;
  collapsed?: boolean;
}

export default function Branding({ className, light = false, collapsed = false }: BrandingProps) {
  const { settings, loading } = useBranding();
  const { t } = useTranslation(); // round 4 N4: no English line under an Arabic report

  if (loading) return null;

  const content = (
    <>
      {!collapsed && <span>{t('branding.powered_by')}</span>}
      {/* A real space for a screen reader and for a copy: the gap between the two is drawn by flex only. */}
      {!collapsed && ' '}
      <span data-branding-name="" className={cn("font-black", light ? "text-white" : "text-brand")}>
        {settings.companyName}
      </span>
      {!collapsed && <ExternalLink size={10} aria-hidden="true" className="opacity-50" />}
    </>
  );

  return (
    <div className={cn("flex items-center justify-center gap-1.5 py-4", className)}>
      <a 
        href={settings.websiteUrl}
        target="_blank" 
        rel="noopener noreferrer"
        data-branding=""
        className={cn(
          "flex items-center gap-1 min-h-6 text-sm font-bold transition-all hover:opacity-80",
          light ? "text-white/60" : "text-content-muted",
          collapsed && "flex-col gap-0.5"
        )}
      >
        {content}
      </a>
    </div>
  );
}
