import { motion } from 'motion/react';
import { Clock, X, ShoppingBag } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { StaffMember } from './staffMember';
import type { Order, Role } from '../../types';
import type { TFunction } from 'i18next';
import { dateText } from '../../lib/dateText';
import { StaffCutToggle } from './StaffCutToggle';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Staff.tsx. */
interface StaffDetailsModalProps {
  setSelectedStaffForDetails: React.Dispatch<React.SetStateAction<StaffMember | null>>;
  selectedStaffForDetails: StaffMember;
  roles: Role[];
  t: TFunction<"translation", undefined>;
  orders: Order[];
}

export default function StaffDetailsModal({ setSelectedStaffForDetails, selectedStaffForDetails, roles, t, orders }: StaffDetailsModalProps) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[150] flex items-center justify-center p-4 main-640:p-6">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setSelectedStaffForDetails(null)}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-surface rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden relative z-10 max-h-[90vh] flex flex-col border border-border"
      >
        <div className="p-6 border-b border-border flex justify-between items-center bg-surface-muted">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-surface shadow-sm flex items-center justify-center text-brand font-black text-xl">
              {selectedStaffForDetails.name.charAt(0)}
            </div>
            <div>
              <h2 className="text-xl font-black text-content">{selectedStaffForDetails.name}</h2>
              <p className="text-sm font-bold text-content-muted uppercase">
                {roles.find(r => r.roleKey === selectedStaffForDetails.role)?.name || selectedStaffForDetails.role}
              </p>
            </div>
          </div>
          <button onClick={() => setSelectedStaffForDetails(null)} className="p-2 hover:bg-surface rounded-full transition-colors shadow-sm">
            <X size={24} className="text-content-muted" />
          </button>
        </div>
        
        <div className="p-4 main-640:p-8 overflow-y-auto space-y-6">
          <div className="grid grid-cols-1 main-640:grid-cols-3 gap-4">
            <div className="bg-surface-muted p-4 rounded-2xl text-center">
              <p className="text-sm text-content-muted font-black uppercase mb-1">{t('staff.total_tasks')}</p>
              <p className="text-2xl font-black text-content">{selectedStaffForDetails.performance?.totalHandled}</p>
            </div>
            <div className="bg-brand/10 p-4 rounded-2xl text-center">
              <p className="text-sm text-brand font-black uppercase mb-1">{t('staff.in_progress')}</p>
              <p className="text-2xl font-black text-brand">{selectedStaffForDetails.performance?.active}</p>
            </div>
            <div className="bg-success/5 p-4 rounded-2xl text-center">
              <p className="text-sm text-success font-black uppercase mb-1">{t('staff.completed_tasks')}</p>
              <p className="text-2xl font-black text-success">{selectedStaffForDetails.performance?.completed}</p>
            </div>
          </div>
    
          <StaffCutToggle staffId={selectedStaffForDetails.id} />

          <div className="space-y-4">
            <h3 className="font-black text-content flex items-center gap-2">
              <Clock size={18} className="text-brand" />
              {t('staff.recent_handled_orders')}
            </h3>
            <div className="space-y-3">
              {orders
                .filter(order => order.history?.some(h => h.updatedBy === selectedStaffForDetails.name || h.updatedBy === selectedStaffForDetails.email))
                .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime())
                .slice(0, 10)
                .map(order => (
                  <div key={order.id} className="flex items-center justify-between p-4 bg-surface-muted rounded-2xl border border-border">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-xl bg-surface flex items-center justify-center text-content-muted">
                        <ShoppingBag size={20} />
                      </div>
                      <div>
                        <p className="font-bold text-content">{t('staff.order_number', { number: order.orderNumber })}</p>
                        <p className="text-sm text-content-muted font-bold">{dateText(order.updatedAt || '')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={cn(
                        "text-sm font-black px-3 py-1 rounded-full uppercase",
                        order.status === 'delivered' ? "bg-[var(--seen-success-bg)] text-success" :
                        order.status === 'ready' ? "bg-info/10 text-info" : "bg-[var(--seen-warning-bg)] text-warning"
                      )}>
                        {t(`common.status_${order.status}`, order.status)}
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
