import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { isRtlLang } from '../../lib/direction';

/* ============================ مكوّنات فرعية ============================ */

function ConnectButton({
  icon: Icon,
  label,
  hint,
  disabled,
  loading,
  onClick,
}: {
  icon: any;
  label: string;
  hint: string;
  disabled?: boolean;
  loading?: boolean;
  onClick: () => void;
}) {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      title={disabled ? t('settings_page.printer.unsupported_in_browser') : undefined}
      className={cn(
        'p-4 border rounded-2xl transition-all space-1.5 group',
        isRtl ? 'text-right' : 'text-left',
        'space-y-1.5',
        disabled
          ? 'bg-surface-muted/50 border-border opacity-50 cursor-not-allowed'
          : 'bg-surface-muted hover:bg-brand/10 border-border hover:border-brand/40'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-black text-sm text-content group-hover:text-brand">{label}</span>
        {loading ? <Loader2 size={16} className="animate-spin text-brand" /> : <Icon size={16} className="text-content-muted" />}
      </div>
      <p className="text-sm text-content-muted font-medium">{hint}</p>
    </button>
  );
}

export default ConnectButton;
