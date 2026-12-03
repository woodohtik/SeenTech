import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase/client';
import { OrderItem, Staff } from '../types';
import { Scissors, Search, FileSpreadsheet, Loader2, DollarSign } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { useTranslation } from 'react-i18next';
import { useDirection } from '../lib/direction';
import { PriceDisplay } from './PriceDisplay';
import { SmartSelect } from './ui/SmartSelect';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import type { TooltipValueType } from 'recharts';
import { localeOf } from '../lib/direction';
import i18n from '../i18n/config';
import { dateTimeText } from '../lib/dateText';

interface TailorStatementReportProps {
  tenantId: string;
}

interface TailorCommissionData {
  id: string;
  order_number: number;
  customer_name: string;
  calculated_commission: number;
  updated_at: string;
  /** When the commission fell due (P6, MONEY-20); older orders carry their last update. */
  commission_at?: string | null;
  assigned_tailor_id: string;
  status: string;
}

export default function TailorStatementReport({ tenantId }: TailorStatementReportProps) {
  const { t } = useTranslation();
  const { dir } = useDirection();
  const [tailors, setTailors] = useState<Staff[]>([]);
  const [selectedTailor, setSelectedTailor] = useState<string>('all');
  const [commissions, setCommissions] = useState<TailorCommissionData[]>([]);
  const [loading, setLoading] = useState(true);
  const { handleError } = useToast();

  useEffect(() => {
    fetchTailors();
    fetchCommissions();
  }, [tenantId, selectedTailor]);

  const fetchTailors = async () => {
    try {
      // pin_hash intentionally excluded — never expose bcrypt PIN hashes in
      // a multi-row listing (see security note in Staff.tsx).
      const { data, error } = await supabase
        .from('staff')
        .select('id, tenant_id, uid, name, email, phone, role, role_id, branch_id, status, must_change_pin, is_test, commission_type, commission_value, has_seen_onboarding, created_at, updated_at')
        .eq('tenant_id', tenantId)
        .eq('role', 'tailor');
      
      if (error) throw error;
      
      const parsedTailors = (data || []).map(t => ({
        id: t.id,
        name: t.name,
      })) as Staff[];
      
      setTailors(parsedTailors);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchCommissions = async () => {
    try {
      setLoading(true);

      // Bug report (sprint 2 reports engine, 2026-11-17): this used to
      // read order_items.calculated_commission, which has never once
      // been populated for a real تفصيل order -- those orders never get
      // an order_items row at all (their items live in orders.notes).
      // Commission tracking moved to the order itself (one tailor, one
      // commission per order); orders.calculated_commission is the real
      // source now.
      let query = supabase
        .from('orders')
        .select('id, order_number, customer_name, calculated_commission, commission_at, updated_at, assigned_tailor_id, status')
        .eq('tenant_id', tenantId)
        .not('calculated_commission', 'is', null);

      if (selectedTailor !== 'all') {
        query = query.eq('assigned_tailor_id', selectedTailor);
      }

      const { data, error } = await query;

      if (error) throw error;
      setCommissions(data || []);

    } catch (err: any) {
      handleError(err, t('tailors.statement.fetch_error'));
    } finally {
      setLoading(false);
    }
  };

  const totalCommission = commissions.reduce((sum, item) => sum + (item.calculated_commission || 0), 0);

  const monthlyChartData = useMemo(() => {
    const map = new Map<string, { label: string, total: number, dateVal: number }>();
    commissions.forEach(c => {
      const date = new Date(c.commission_at || c.updated_at);
      const yearMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = date.toLocaleString(localeOf(i18n.language), { month: 'short', year: 'numeric' });
      if (!map.has(yearMonth)) {
        map.set(yearMonth, { label, total: 0, dateVal: new Date(date.getFullYear(), date.getMonth(), 1).getTime() });
      }
      map.get(yearMonth)!.total += (c.calculated_commission || 0);
    });
    return Array.from(map.values())
      .sort((a, b) => a.dateVal - b.dateVal)
      .map(d => ({ name: d.label, total: d.total }));
  }, [commissions]);

  const tailorChartData = useMemo(() => {
    if (selectedTailor !== 'all') return [];
    const map = new Map<string, number>();
    commissions.forEach(c => {
       const tailorName = tailors.find(t => t.id === c.assigned_tailor_id)?.name || t('sales.unknown');
       map.set(tailorName, (map.get(tailorName) || 0) + (c.calculated_commission || 0));
    });
    return Array.from(map.entries())
       .map(([name, total]) => ({ name, total }))
       .sort((a, b) => b.total - a.total);
  }, [commissions, tailors, selectedTailor]);

  return (
    <div className="space-y-6" dir={dir}>
      <div className="flex flex-col main-640:flex-row items-stretch main-640:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-brand/10 text-brand rounded-xl flex items-center justify-center">
            <Scissors size={20} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-content">{t('tailors.statement.title')}</h2>
            <p className="text-sm text-content-muted">{t('tailors.statement.subtitle')}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <SmartSelect
            value={selectedTailor}
            onChange={(v) => setSelectedTailor(v)}
            className="w-auto min-w-[200px] rounded-xl px-4 py-2"
            options={[
              { value: 'all', label: t('tailors.statement.all_tailors') },
              ...tailors.map(tailor => ({ value: tailor.id, label: tailor.name })),
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 main-720:grid-cols-3 gap-6">
        <div className="bg-brand/5 p-6 rounded-2xl border border-brand/10 flex items-center gap-4">
          <div className="w-12 h-12 bg-brand/10 text-brand rounded-xl flex items-center justify-center">
            <DollarSign size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-brand/80 mb-1">{t('tailors.statement.total_commissions')}</p>
            <div className="text-2xl font-black text-brand">
              <PriceDisplay amount={totalCommission} />
            </div>
          </div>
        </div>

        <div className="bg-success/5 p-6 rounded-2xl border border-success/10 flex items-center gap-4">
          <div className="w-12 h-12 bg-[var(--seen-success-bg)] text-success rounded-xl flex items-center justify-center">
            <Scissors size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-success/80 mb-1">{t('tailors.statement.completed_orders_count')}</p>
            <div className="text-2xl font-black text-success">
              {commissions.length}
            </div>
          </div>
        </div>
      </div>

      {!loading && commissions.length > 0 && (
        <div className={`grid grid-cols-1 ${selectedTailor === 'all' && tailorChartData.length > 0 ? 'main-900:grid-cols-2' : ''} gap-6`}>
          <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm">
            <h3 className="text-lg font-bold text-content mb-6">{t('tailors.statement.monthly_trend')}</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyChartData}>
                  <defs>
                    <linearGradient id="colorCommission" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--brand)" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="var(--brand)" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 14, fill: 'var(--content-muted)' }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 14, fill: 'var(--content-muted)' }} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    formatter={(value?: TooltipValueType) => [`${(Number(value) || 0).toFixed(2)} ${t('common.currency_word')}`, t('tailors.statement.commissions')]}
                  />
                  <Area type="monotone" dataKey="total" stroke="var(--brand)" strokeWidth={3} fillOpacity={1} fill="url(#colorCommission)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {selectedTailor === 'all' && tailorChartData.length > 0 && (
            <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm">
              <h3 className="text-lg font-bold text-content mb-6">{t('tailors.statement.distribution_by_tailor')}</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={tailorChartData} layout="vertical" margin={{ top: 0, right: 0, left: 40, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="var(--border)" />
                    <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 14, fill: 'var(--content-muted)' }} />
                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 14, fill: 'var(--content-muted)' }} />
                    <Tooltip 
                      cursor={{ fill: 'var(--surface-muted)' }}
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                      formatter={(value?: TooltipValueType) => [`${(Number(value) || 0).toFixed(2)} ${t('common.currency_word')}`, t('tailors.statement.commissions')]}
                    />
                    <Bar dataKey="total" fill="var(--success)" radius={[0, 4, 4, 0]} barSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="bg-surface rounded-2xl border border-border shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 flex justify-center">
            <Loader2 className="w-8 h-8 text-brand animate-spin" />
          </div>
        ) : commissions.length === 0 ? (
          <div className="p-12 text-center text-content-muted">
            {t('tailors.statement.no_records')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right min-w-max">
              <thead className="bg-surface-muted/50">
                <tr>
                  <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('dashboard.cashier.col_order_number')}</th>
                  <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('tailors.statement.col_customer')}</th>
                  <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('tailors.statement.col_tailor')}</th>
                  <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('tailors.statement.col_completion_date')}</th>
                  <th className="px-6 py-4 text-sm font-black text-content-muted uppercase">{t('tailors.statement.col_earned_commission')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {commissions.map((item) => {
                  const tailor = tailors.find(t => t.id === item.assigned_tailor_id);
                  return (
                    <tr key={item.id} className="hover:bg-surface-muted/50 transition-colors">
                      <td className="px-6 py-4 font-bold text-content">
                        #{item.order_number}
                      </td>
                      <td className="px-6 py-4 text-content font-medium">
                        {item.customer_name}
                      </td>
                      <td className="px-6 py-4 text-content font-medium">
                        {tailor?.name || t('sales.unknown')}
                      </td>
                      <td className="px-6 py-4 text-content-muted" dir="ltr">
                        {dateTimeText(item.commission_at || item.updated_at)}
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-3 py-1 bg-[var(--seen-success-bg)] text-success font-bold rounded-lg text-sm">
                          <PriceDisplay amount={item.calculated_commission} />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
