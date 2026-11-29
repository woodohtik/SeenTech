import { TrendingUp, X, Search, ArrowUpDown, FileSpreadsheet } from 'lucide-react';
import { cn } from '../../lib/utils';
import { PriceDisplay } from '../PriceDisplay';
import { motion } from 'motion/react';
import { IconInput } from '../ui/IconInput';
import { useTranslation } from 'react-i18next';

const DrillDownModal = ({ 
  drillDown, 
  drillSearch, 
  setDrillSearch, 
  drillSort, 
  setDrillSort, 
  setDrillDown,
  exportToExcel
}: any) => {
  const { t, i18n } = useTranslation();
  if (!drillDown) return null;

  const isRtl = i18n.language !== 'en';
  const dir = isRtl ? 'rtl' : 'ltr';
  const textAlignmentClass = isRtl ? 'text-right' : 'text-left';

  const filteredData = drillDown.data
    .filter((item: any) => 
      Object.values(item).some(val => 
        String(val).toLowerCase().includes(drillSearch.toLowerCase())
      )
    )
    .sort((a: any, b: any) => {
      const valA = a[drillSort.key];
      const valB = b[drillSort.key];
      if (drillSort.dir === 'asc') return valA > valB ? 1 : -1;
      return valA < valB ? 1 : -1;
    });

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
      <motion.div 
        initial={{ scale: 0.95, opacity: 0, y: 20 }} 
        animate={{ scale: 1, opacity: 1, y: 0 }} 
        exit={{ scale: 0.95, opacity: 0, y: 20 }}
        className={cn("relative w-full max-w-[clamp(320px,94vw,1100px)] max-h-[90vh] rounded-[var(--radius-card)] bg-[var(--surface)] shadow-2xl flex flex-col my-auto border border-border overflow-hidden", textAlignmentClass)}
        dir={dir}
      >
        {/* Header (Fixed) */}
        <div className="sticky top-0 z-10 flex items-center justify-between p-4 main-640:p-6 border-b border-[var(--border)] bg-[var(--surface)] shrink-0 bg-surface-muted/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-brand text-white rounded-2xl shrink-0 shadow-sm">
              <TrendingUp size={20} />
            </div>
            <div>
              <h3 className="text-base main-640:text-lg main-900:text-xl font-black text-content">{drillDown.title}</h3>
              <p className="text-sm text-content-muted font-bold uppercase leading-none mt-0.5">{t('dashboard.drill_down_title')}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => exportToExcel(filteredData, drillDown.type)}
              className="flex items-center gap-2 bg-[var(--seen-success-bg)] px-4 py-2 rounded-xl border border-success/20 text-sm font-bold text-success hover:bg-success/20 transition-all cursor-pointer"
            >
              <FileSpreadsheet size={16} />
              {t('dashboard.export_excel')}
            </button>
            <button type="button" onClick={() => setDrillDown(null)} className="p-2 hover:bg-surface-muted rounded-full transition-colors text-content-muted cursor-pointer">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto">
          <div className="p-4 main-640:p-6 bg-surface border-b border-border flex gap-4">
            <IconInput
              type="text"
              startIcon={Search}
              placeholder={t('dashboard.search_results')}
              value={drillSearch}
              onChange={(e) => setDrillSearch(e.target.value)}
              containerClassName="flex-1"
            />
          </div>

          <div className="flex-1 overflow-x-auto whitespace-nowrap scrollbar-hide p-4">
            <div className="bg-surface rounded-2xl border border-border overflow-hidden min-w-max">
              <table className="w-full text-right" dir={dir}>
                <thead className="bg-surface-muted text-sm font-black text-content-muted uppercase sticky top-0 z-10">
                  <tr>
                    {Object.keys(drillDown.data[0] || {}).filter(k => k !== 'id').map((key, headIdx) => (
                      <th 
                        key={`${key}-${headIdx}`} 
                        className={cn("px-6 py-4 cursor-pointer hover:text-brand transition-colors", textAlignmentClass)}
                        onClick={() => setDrillSort({ key, dir: drillSort.key === key && drillSort.dir === 'asc' ? 'desc' : 'asc' })}
                      >
                        <div className="flex items-center gap-2">
                          {key}
                          <ArrowUpDown size={12} />
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredData.map((row: any, i: number) => (
                    <tr key={row.id || i} className="hover:bg-brand/5 transition-colors">
                      {Object.entries(row).filter(([k]) => k !== 'id').map(([key, val], entryIdx) => (
                        <td key={`${key}-${entryIdx}`} className={cn("px-6 py-4 text-sm font-bold text-content/80", textAlignmentClass)}>
                          {typeof val === 'number' && (
                            key.toLowerCase().includes('amount') || 
                            key.toLowerCase().includes('total') ||
                            key === t('common.amount', 'المبلغ') ||
                            key === t('common.remaining', 'المتبقي') ||
                            key === t('common.total', 'الإجمالي') ||
                            key.includes(t('common.amount')) ||
                            key.includes(t('common.remaining')) ||
                            key.includes(t('common.total'))
                          ) ? <PriceDisplay amount={val} /> : 
                           key === t('common.method', 'طريقة الدفع') || key === t('common.payment_methods.title', 'الطريقة') || key === t('common.payment_method', 'طريقة الدفع:') ? (
                             val === 'cash' ? t('common.payment_methods.cash') :
                             val === 'network' ? t('common.payment_methods.network') :
                             val === 'cash_on_delivery' ? t('common.payment_methods.cash_on_delivery') :
                             val === 'partial' ? t('common.payment_methods.partial') : String(val)
                           ) : key === t('common.status', 'الحالة') ? (
                             val === 'pending' ? t('common.status_pending', 'معلق') :
                             val === 'measurements_taken' ? t('common.status_measurements_taken', 'أخذ المقاسات') :
                             val === 'cutting' ? t('common.status_cutting', 'قص القماش') :
                             val === 'sewing' ? t('common.status_sewing', 'خياطة') :
                             val === 'embroidery' ? t('common.status_embroidery', 'تطريز') :
                             val === 'ironing_packaging' ? t('common.status_ironing_packaging', 'كوي وتغليف') :
                             val === 'ready' ? t('common.status_ready', 'جاهز للاستلام') :
                             val === 'delivered' ? t('common.status_delivered', 'تم التسليم') : val === 'partial_delivered' ? t('common.status_partial_delivered', 'تسليم جزئي') : val === 'cancelled' ? t('common.status_cancelled', 'ملغي') :
                             val === 'in_progress' ? t('common.status_in_progress', 'قيد التنفيذ') : String(val)
                           ) : String(val)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
    </motion.div>
  </div>
  );
};

export default DrillDownModal;
