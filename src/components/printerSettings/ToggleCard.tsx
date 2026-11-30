import { cn } from '../../lib/utils';

function ToggleCard({
  icon: Icon,
  title,
  desc,
  value,
  onChange,
}: {
  icon: any;
  title: string;
  desc: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="bg-surface p-4 main-640:p-6 rounded-2xl border border-border shadow-xs">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-3 bg-brand/10 text-brand rounded-2xl shrink-0">
            <Icon size={20} />
          </div>
          <div className="min-w-0">
            <h4 className="font-black text-sm text-content">{title}</h4>
            <p className="text-sm text-content-muted font-medium mt-0.5">{desc}</p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={value}
          onClick={() => onChange(!value)}
          className={cn(
            'w-12 h-6 rounded-full transition-colors relative shrink-0 flex items-center px-1',
            value ? 'bg-brand justify-end' : 'bg-border justify-start'
          )}
        >
          <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
        </button>
      </div>
    </div>
  );
}

export default ToggleCard;
