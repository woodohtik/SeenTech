import { isRtlLang } from '../../lib/direction';
import type { TFunction, i18n } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Orders.tsx. */
interface FabricShortageModalProps {
  i18n: i18n;
  t: TFunction<"translation", undefined>;
  fabricShortage: { args: Record<string, unknown>; message: string; };
  setFabricShortage: React.Dispatch<React.SetStateAction<{ args: Record<string, unknown>; message: string; } | null>>;
  router: { refresh: () => void; push: (path: string) => void; replace: (path: string) => void; back: () => void; };
  canReconcileStock: boolean;
  shortageReason: string;
  setShortageReason: React.Dispatch<React.SetStateAction<string>>;
  continueWithShortage: () => Promise<void>;
  shortageBusy: boolean;
}

export default function FabricShortageModal({ i18n, t, fabricShortage, setFabricShortage, router, canReconcileStock, shortageReason, setShortageReason, continueWithShortage, shortageBusy }: FabricShortageModalProps) {
  return (
    <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="fabric-shortage-title">
      <div className="w-full max-w-md rounded-3xl bg-surface p-6 shadow-2xl border border-border space-y-4" dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}>
        <h3 id="fabric-shortage-title" className="text-lg font-black text-content">{t('orders.fabric_shortage_title')}</h3>
        <p className="text-sm font-bold text-content">{fabricShortage.message}</p>
        <button type="button" onClick={() => { setFabricShortage(null); router.push('/inventory'); }}
          className="w-full min-h-12 rounded-2xl bg-brand text-white font-bold">
          {t('orders.fabric_shortage_receive')}
        </button>
        {canReconcileStock && (
          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-sm font-bold text-content-muted">{t('orders.fabric_shortage_continue_hint')}</p>
            <input value={shortageReason} onChange={(e) => setShortageReason(e.target.value)}
              placeholder={t('orders.fabric_shortage_reason')} aria-label={t('orders.fabric_shortage_reason')}
              className="w-full min-h-11 rounded-xl border border-border bg-surface-muted px-3 text-sm" />
            <button type="button" onClick={() => void continueWithShortage()} disabled={shortageBusy || shortageReason.trim().length < 3}
              className="w-full min-h-12 rounded-2xl border border-warning text-warning font-bold disabled:opacity-50">
              {t('orders.fabric_shortage_continue')}
            </button>
          </div>
        )}
        <button type="button" onClick={() => setFabricShortage(null)} className="w-full min-h-11 rounded-2xl font-bold text-content-muted">
          {t('orders.cancel_back')}
        </button>
      </div>
    </div>
  );
}
