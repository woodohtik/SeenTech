import { X } from 'lucide-react';
import { Dialog } from '@headlessui/react';
import { IconInput } from '../ui/IconInput';
import type { TFunction } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/POS.tsx. */
interface B2BDataModalProps {
  isB2bModalOpen: boolean;
  setIsB2bModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
  b2bData: { companyName: string; trn: string; };
  setB2bData: React.Dispatch<React.SetStateAction<{ companyName: string; trn: string; }>>;
  setIsB2B: React.Dispatch<React.SetStateAction<boolean>>;
}

export default function B2BDataModal({ isB2bModalOpen, setIsB2bModalOpen, isRtl, t, b2bData, setB2bData, setIsB2B }: B2BDataModalProps) {
  return (
    <Dialog open={isB2bModalOpen} onClose={() => setIsB2bModalOpen(false)} className="relative z-[100]" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 overflow-y-auto flex items-end main-640:items-center justify-center p-0 main-640:p-4">
        <Dialog.Panel className="w-full max-w-md bg-surface p-6 rounded-t-3xl main-640:rounded-2xl shadow-xl border border-border">
          <div className="flex justify-between items-center mb-6">
            <Dialog.Title className="text-xl font-bold text-content">{t('pos.b2b_data_title')}</Dialog.Title>
            <button onClick={() => setIsB2bModalOpen(false)} aria-label={t('common.close')} className="p-2 hover:bg-surface-muted rounded-full">
              <X size={20} />
            </button>
          </div>
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-content mb-2">{t('pos.company_name')} <span className="text-danger">*</span></label>
              <IconInput
                type="text"
                placeholder={t('pos.company_name_placeholder')}
                value={b2bData.companyName}
                onChange={e => setB2bData({...b2bData, companyName: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-content mb-2">{t('pos.trn_label_clean')} <span className="text-danger">*</span></label>
              <IconInput
                type="text"
                placeholder={t('common.trn_placeholder')}
                value={b2bData.trn}
                onChange={e => setB2bData({...b2bData, trn: e.target.value})}
              />
            </div>
          </div>
    
          <div className="mt-8 flex gap-3">
            <button
              onClick={() => setIsB2bModalOpen(false)}
              className="flex-1 py-3 bg-brand text-white font-bold rounded-xl hover:bg-brand/90 transition-colors"
              disabled={!b2bData.companyName || !b2bData.trn}
            >
              {t('pos.update_and_continue')}
            </button>
            <button
              onClick={() => {
                if (!b2bData.companyName || !b2bData.trn) {
                  setIsB2B(false);
                  setB2bData({ companyName: '', trn: '' });
                }
                setIsB2bModalOpen(false);
              }}
              className="py-3 px-6 bg-surface-muted text-content font-bold rounded-xl hover:bg-border transition-colors"
            >
              {t('common.cancel')}
            </button>
          </div>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}
