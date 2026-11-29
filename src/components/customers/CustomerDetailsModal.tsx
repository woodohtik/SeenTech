import { MeasurementSelector } from '../measurements/MeasurementSelector';
import React, { useState } from 'react';
import { type MeasurementUnit } from '../../utils/measurementUnits';
import { measurementSetFor } from '../../constants/measurementFields';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { useTranslation } from 'react-i18next';
import { Plus, UserPlus, Ruler, Edit2, History, ShoppingBag, ChevronDown, X, Info, Zap, Scissors } from 'lucide-react';
import { Customer, Measurements, Order } from '../../types';
import { motion, AnimatePresence } from 'motion/react';
import { CustomerStylePreferences } from './CustomerStylePreferences';
import { CustomerOrderHistory } from './CustomerOrderHistory';
import { CustomerMeasurementsGrid } from './CustomerMeasurementsGrid';
import { cn } from '../../lib/utils';
import { isRtlLang } from '../../lib/direction';

const DetailSection = ({ title, icon: Icon, children, defaultOpen = true }: any) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  return (
    <div className="bg-surface rounded-2xl main-640:rounded-3xl border border-border shadow-sm overflow-hidden">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full p-3.5 main-640:p-5 flex items-center justify-between bg-surface-muted/50 hover:bg-surface-muted transition-colors"
      >
        <div className="flex items-center gap-2 main-640:gap-3">
          <div className="p-1.5 main-640:p-2 bg-surface rounded-lg main-640:rounded-xl text-brand shadow-sm">
            <Icon size={16} className="main-640:w-5 main-640:h-5" />
          </div>
          <h3 className="text-sm font-black text-content uppercase">{title}</h3>
        </div>
        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown size={16} className="text-content-muted main-640:w-5 main-640:h-5" />
        </motion.div>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
          >
            <div className="p-4 main-640:p-6 border-t border-border">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
const CustomerDetailsModal = ({
  customer,
  onClose,
  onEdit,
  orders,
  onNewOrder,
  visualLabels,
  visualIcons,
  measurementUnit,
  showMeasurements = true
}: {
  customer: Customer,
  onClose: () => void,
  onEdit: () => void,
  orders: Order[],
  onNewOrder: () => void,
  visualLabels: Record<string, string>,
  visualIcons: Record<string, React.ReactNode>,
  measurementUnit: MeasurementUnit,
  /** False without «عرض مقاسات العملاء» in a women's shop. */
  showMeasurements?: boolean
}) => {
  const { capabilities: verticalCapabilities } = useVerticalConfig();
  const hasBodyMeasurements = measurementSetFor(verticalCapabilities.body_measurements).length > 0 && showMeasurements;
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[150] flex items-end main-640:items-center justify-center p-0 main-640:p-6 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className={cn("bg-surface w-full max-w-5xl rounded-t-3xl main-640:rounded-3xl shadow-2xl relative z-10 overflow-hidden flex flex-col max-h-[92vh] main-640:max-h-[90vh] border border-border", isRtl ? "text-right" : "text-left")}
      >
        <div className="p-4 main-640:p-6 border-b border-border flex justify-between items-center bg-brand/5">
          <div className="flex items-center gap-2.5 main-640:gap-3">
            <div className="p-2.5 main-640:p-3 bg-brand text-white rounded-xl main-640:rounded-2xl">
              <UserPlus size={20} className="main-640:w-6 main-640:h-6" />
            </div>
            <div>
              <h2 className="text-base main-640:text-xl font-black text-content flex items-center gap-1.5 main-640:gap-2">
                {customer.name}
                {customer.isB2B && (
                   <span className="bg-brand text-white px-1.5 py-0.5 rounded-md text-sm uppercase font-black">B2B</span>
                )}
              </h2>
              <p className="text-sm text-content-muted font-bold">{customer.phone}</p>
            </div>
          </div>
          <button aria-label={t('common.close')} onClick={onClose} className="p-1.5 main-640:p-2 hover:bg-surface rounded-full transition-colors shadow-sm min-w-11 min-h-11 inline-flex items-center justify-center">
            <X size={20} className="text-content-muted main-640:w-6 main-640:h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 main-640:p-6 space-y-4 main-640:space-y-6" dir={isRtl ? "rtl" : "ltr"}>
          {customer.isB2B && (
             <DetailSection title={t('customers.b2b_data')} icon={ShoppingBag}>
                <div className="grid grid-cols-1 main-720:grid-cols-2 gap-4">
                   <div className="bg-surface p-4 rounded-xl main-640:rounded-2xl border border-border">
                      <p className="text-sm text-content-muted font-black uppercase mb-1">{t('customers.company_name_label')}</p>
                      <p className="text-sm font-black text-content">{customer.companyName || t('orders.none')}</p>
                   </div>
                   <div className="bg-surface p-4 rounded-xl main-640:rounded-2xl border border-border">
                      <p className="text-sm text-content-muted font-black uppercase mb-1">{t('customers.trn_label')}</p>
                      <p className="text-sm font-mono font-black text-content">{customer.trn || t('orders.none')}</p>
                   </div>
                </div>
             </DetailSection>
          )}

{hasBodyMeasurements && (
          <>
          {/* Measurements Section */}
          <DetailSection title={t('customers.current_measurements')} icon={Ruler}>
            {/* seen-merchant-trial-test-2026-11-26.md: filled ones as cards, empty ones on one line. */}
            <CustomerMeasurementsGrid measurements={customer.measurements} unit={measurementUnit} />
          </DetailSection>
          </>
          )}

          {/* Visual Details Section */}
          <DetailSection title={t('customers.visual_details_chart')} icon={Zap}>
            <div className="grid grid-cols-2 main-720:grid-cols-3 main-900:grid-cols-5 gap-3 main-640:gap-4">
              {[
                { label: t('customers.collar'), value: customer.measurements?.collarType, desc: t('customers.collar_desc') },
                { label: t('customers.cuff'), value: customer.measurements?.cuffType, desc: t('customers.cuff_desc') },
                { label: t('customers.pocket'), value: customer.measurements?.pocketType, desc: t('inventory.pocket_type') },
                { label: t('customers.chest_style'), value: customer.measurements?.chestStyle, desc: t('inventory.chest_style') },
                { label: t('customers.shoulder_style'), value: customer.measurements?.shoulderStyle, desc: t('customers.shoulder_style_desc') },
              ].map((v) => (
                <div key={v.label} className="bg-surface p-3 main-640:p-4 rounded-2xl main-640:rounded-3xl border border-border flex flex-col items-center text-center group hover:border-brand/40 transition-all shadow-sm">
                  <div className="w-12 h-12 main-640:w-16 main-640:h-16 bg-brand/5 text-brand rounded-xl main-640:rounded-2xl flex items-center justify-center mb-2 main-640:mb-3 group-hover:scale-110 transition-transform shadow-inner">
                    {v.value ? visualIcons[v.value] : <Info size={20} className="opacity-20 main-640:w-6 main-640:h-6" />}
                  </div>
                  <p className="text-sm text-brand/60 font-black uppercase mb-1">{v.label}</p>
                  <p className="text-sm font-black text-content truncate w-full">
                    {v.value ? visualLabels[v.value] : t('orders.not_specified')}
                  </p>
                  <p className="text-sm text-content-muted font-bold mt-0.5">{v.desc}</p>
                </div>
              ))}
            </div>
          </DetailSection>

          {/* Garment Blueprint Section */}
          <DetailSection title={t('customers.garment_blueprint')} icon={Scissors}>
            <div className="bg-surface-muted/30 rounded-2xl p-2 main-640:p-4 border border-border pointer-events-none overflow-x-auto scrollbar-hide">
              <MeasurementSelector set={verticalCapabilities.body_measurements}
                values={(customer.measurements as Measurements) || {}}
                onChange={() => {}} // Read-only in details view
                readOnly={true}
                measurementUnit={measurementUnit}
              />
            </div>
          </DetailSection>

          {/* Style Preferences Section */}
          <DetailSection title={t('customers.design_preferences')} icon={ShoppingBag} defaultOpen={false}>
            {/* seen-merchant-trial-test-2026-11-26.md: the saved style fields, as the order form reads them. */}
            <CustomerStylePreferences measurements={customer.measurements as Record<string, unknown> | null} />
          </DetailSection>

          {/* Order History Section */}
          <DetailSection title={t('customers.order_history')} icon={History} defaultOpen={false}>
            {/* seen-merchant-trial-test-2026-11-26.md: the order's own number and real stage. */}
            <CustomerOrderHistory orders={orders as any} />
          </DetailSection>

          {customer.notes && (
            <DetailSection title={t('common.notes')} icon={Info} defaultOpen={false}>
              <p className="text-sm text-content-muted leading-relaxed bg-warning/5 p-4 rounded-xl main-640:rounded-2xl border border-warning/10">
                {customer.notes}
              </p>
            </DetailSection>
          )}
        </div>

        {/* Footer (Fixed) */}
        <div className="sticky bottom-0 z-10 shrink-0 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] main-640:px-6 main-640:pt-6 main-640:pb-[calc(1.5rem+env(safe-area-inset-bottom))] border-t border-[var(--border)] bg-[var(--surface)] flex gap-2.5 main-640:gap-3 text-sm main-640:text-base">
          <button 
            onClick={onEdit}
            className="flex-1 flex items-center justify-center gap-1.5 main-640:gap-2 bg-surface text-content py-3 rounded-xl font-bold border border-border hover:bg-surface-muted transition-all"
          >
            <Edit2 size={16} className="main-640:w-[18px] main-640:h-[18px]" />
            <span>{t('customers.edit_data')}</span>
          </button>
          <button 
            onClick={onNewOrder}
            className="flex-1 flex items-center justify-center gap-1.5 main-640:gap-2 bg-brand text-white py-3 rounded-xl font-bold hover:bg-brand/90 transition-all shadow-lg shadow-brand/10"
          >
            <Plus size={16} className="main-640:w-[18px] main-640:h-[18px]" />
            <span>{t('orders.create_new_order')}</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export { DetailSection };
export default CustomerDetailsModal;
