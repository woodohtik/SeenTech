import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase/client';
import { localeOf } from '../../lib/direction';
import { exportTenantData } from '../../services/tenantExportService';
import { DialogFrame } from '../ui/DialogFrame';
import { SHOP_DELETE_WITHIN_DAYS, SHOP_EXPORT_DAYS } from '../../legal/shopRetention';

/** A row of admin_shops_due_deletion() (20270217000001_shop_deletion_by_founder.sql). */
export interface DueShop {
  tenant_id: string;
  name: string;
  owner_email: string | null;
  subscription_status: string;
  was_trial: boolean;
  locked_at: string | null;
  data_kept_until: string;
  delete_by: string;
  is_due: boolean;
  days_to_deadline: number;
  pending_request: boolean;
  trashed_at: string | null;
  exported_after_trash: boolean;
}

export type DeletionStep = 'wait' | 'review' | 'trash' | 'export' | 'delete';

/**
 * What comes next for a shop. The order is the server's own
 * (permanently_delete_tenant refuses a shop that is not in the bin, or has no
 * copy taken after it went there). A payment proof under review stops
 * everything: it is reviewed first.
 */
export function nextStep(row: DueShop): DeletionStep {
  if (!row.is_due) return 'wait';
  if (row.pending_request) return 'review';
  if (!row.trashed_at) return 'trash';
  if (!row.exported_after_trash) return 'export';
  return 'delete';
}

type Lang = 'ar' | 'en' | 'ur';
const TEXT: Record<Lang, {
  title: string; intro: string; empty: string; trial: string; paid: string; keptUntil: string; deleteBy: string;
  left: (n: number) => string; late: (n: number) => string; notYet: string; review: string;
  trash: string; export: string; del: string; confirmTrash: string; confirmDelete: string; cancel: string;
  typeName: (name: string) => string; trashNote: string; deleteNote: string; failed: string;
}> = {
  ar: {
    title: 'محلات مستحقة الحذف',
    intro: `لا يُحذف أي محل تلقائياً. بعد ${SHOP_EXPORT_DAYS} يوماً من القفل يصير المحل مستحق الحذف، وموعد حذفه خلال ${SHOP_DELETE_WITHIN_DAYS} يوماً، وكل حذف بتأكيدك أنت: نقل إلى السلة، ثم نسخة من بياناته، ثم الحذف النهائي باسمه.`,
    empty: 'لا يوجد محل مستحق الحذف الآن.',
    trial: 'تجربة', paid: 'اشتراك', keptUntil: 'البيانات محفوظة حتى', deleteBy: 'آخر موعد للحذف',
    left: (n) => `باقي ${n} يوم`, late: (n) => `تجاوز الموعد بـ ${n} يوم`, notYet: 'لم يحن موعده',
    review: 'عنده إثبات دفع ينتظر المراجعة. راجعه من صفحة الاشتراكات قبل أي حذف.',
    trash: 'نقل إلى السلة', export: 'تصدير نسخة', del: 'حذف نهائي',
    confirmTrash: 'تأكيد النقل إلى السلة', confirmDelete: 'تأكيد الحذف النهائي', cancel: 'إلغاء',
    typeName: (name) => `اكتب اسم المحل للتأكيد: ${name}`,
    trashNote: 'المحل ينتقل إلى السلة وتقدر ترجعه منها. لا يُحذف شيء في هذه الخطوة.',
    deleteNote: 'تُحذف بيانات المحل من النظام ولا ترجع. يبقى عندنا: إيصالات اشتراكه وإثباتات تحويله، ونسخة التصدير التي أخذتها، وأرشيف فواتيره الضريبية.',
    failed: 'تعذّر التنفيذ. لم يُحذف شيء.',
  },
  en: {
    title: 'Shops due for deletion',
    intro: `No shop is deleted by itself. ${SHOP_EXPORT_DAYS} days after the lock a shop is due for deletion, to be done within ${SHOP_DELETE_WITHIN_DAYS} days, and each deletion is by your own confirmation: the bin, then a copy of its data, then the final deletion by its name.`,
    empty: 'No shop is due for deletion now.',
    trial: 'Trial', paid: 'Subscription', keptUntil: 'Data kept until', deleteBy: 'Delete by',
    left: (n) => `${n} days left`, late: (n) => `${n} days past the date`, notYet: 'Not due yet',
    review: 'It has a payment proof waiting for review. Review it on the subscriptions page before any deletion.',
    trash: 'Move to the bin', export: 'Export a copy', del: 'Delete for good',
    confirmTrash: 'Confirm moving to the bin', confirmDelete: 'Confirm the final deletion', cancel: 'Cancel',
    typeName: (name) => `Type the shop's name to confirm: ${name}`,
    trashNote: 'The shop moves to the bin and can be restored from it. Nothing is deleted in this step.',
    deleteNote: "The shop's data is deleted from the system and does not come back. What stays with us: its subscription receipts and transfer proofs, the exported copy you took, and the archive of its tax invoices.",
    failed: 'It could not be done. Nothing was deleted.',
  },
  ur: {
    title: 'حذف کے لیے واجب دکانیں',
    intro: `کوئی دکان خود بخود حذف نہیں ہوتی۔ قفل کے ${SHOP_EXPORT_DAYS} دن بعد دکان حذف کے لیے واجب ہو جاتی ہے، ${SHOP_DELETE_WITHIN_DAYS} دن کے اندر، اور ہر حذف آپ کی اپنی تصدیق سے ہوتا ہے: پہلے ردی، پھر ڈیٹا کی نقل، پھر نام لکھ کر حتمی حذف۔`,
    empty: 'ابھی کوئی دکان حذف کے لیے واجب نہیں۔',
    trial: 'آزمائش', paid: 'سبسکرپشن', keptUntil: 'ڈیٹا محفوظ ہے تک', deleteBy: 'حذف کی آخری تاریخ',
    left: (n) => `${n} دن باقی`, late: (n) => `تاریخ سے ${n} دن اوپر`, notYet: 'ابھی وقت نہیں آیا',
    review: 'اس کا ادائیگی کا ثبوت جائزے کا منتظر ہے۔ کسی بھی حذف سے پہلے سبسکرپشن کے صفحے پر اس کا جائزہ لیں۔',
    trash: 'ردی میں منتقل کریں', export: 'نقل برآمد کریں', del: 'حتمی حذف',
    confirmTrash: 'ردی میں منتقلی کی تصدیق', confirmDelete: 'حتمی حذف کی تصدیق', cancel: 'منسوخ',
    typeName: (name) => `تصدیق کے لیے دکان کا نام لکھیں: ${name}`,
    trashNote: 'دکان ردی میں چلی جاتی ہے اور وہاں سے واپس آ سکتی ہے۔ اس مرحلے میں کچھ حذف نہیں ہوتا۔',
    deleteNote: 'دکان کا ڈیٹا سسٹم سے حذف ہو جاتا ہے اور واپس نہیں آتا۔ ہمارے پاس یہ رہتا ہے: اس کی سبسکرپشن کی رسیدیں اور ٹرانسفر کے ثبوت، آپ کی لی ہوئی برآمد شدہ نقل، اور اس کے ٹیکس انوائسز کا آرکائیو۔',
    failed: 'یہ نہیں ہو سکا۔ کچھ حذف نہیں ہوا۔',
  },
};

const BUTTON = 'min-h-11 cursor-pointer rounded-xl px-4 text-sm font-black disabled:cursor-not-allowed disabled:opacity-50';

/**
 * «محلات مستحقة الحذف» (decision 10 of 7 December 2026): the locked shops whose
 * 90 days have ended, with the last day to delete each. The database deletes
 * none of them by itself -- every step here is the founder's press, and the two
 * that change the shop ask for its name.
 */
export default function ShopsDueDeletion() {
  const { i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' || i18n.language === 'ur' ? i18n.language : 'ar';
  const t = TEXT[lang];
  const [rows, setRows] = useState<DueShop[] | null>(null);
  const [asking, setAsking] = useState<{ row: DueShop; step: 'trash' | 'delete' } | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_shops_due_deletion');
    // Refused for everyone but the super admin: they see no list.
    setRows(error ? null : ((data || []) as DueShop[]));
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (rows === null) return null;

  const day = (iso: string) => new Date(iso).toLocaleDateString(localeOf(i18n.language), { dateStyle: 'long' });
  const run = async (work: () => Promise<{ error: unknown } | void>) => {
    setBusy(true);
    setFailed(false);
    try {
      const result = await work();
      if (result && result.error) throw result.error;
      setAsking(null);
      setTyped('');
      await load();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const confirm = () => asking && run(async () => supabase.rpc(
    asking.step === 'trash' ? 'trash_tenant' : 'permanently_delete_tenant',
    { p_tenant_id: asking.row.tenant_id, p_confirm_name: typed },
  ));
  const open = (row: DueShop, step: 'trash' | 'delete') => { setFailed(false); setTyped(''); setAsking({ row, step }); };

  return (
    <section aria-labelledby="due-deletion-title" className="space-y-4 rounded-2xl border border-border bg-surface p-5 main-640:p-8">
      <h3 id="due-deletion-title" className="text-xl font-black text-content">{t.title}</h3>
      <p className="text-sm font-bold leading-relaxed text-content-muted">{t.intro}</p>
      {failed && !asking && <p role="alert" className="text-sm font-black text-danger">{t.failed}</p>}
      {rows.length === 0 ? <p className="text-sm font-bold text-content">{t.empty}</p> : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const step = nextStep(row);
            const late = row.days_to_deadline <= 0;
            return (
              <li key={row.tenant_id} data-testid={`due-shop-${row.tenant_id}`} className="flex flex-col gap-3 rounded-2xl border border-border p-4 main-640:flex-row main-640:items-center main-640:justify-between">
                <div className="space-y-1">
                  <p className="text-base font-black text-content">{row.name} <span className="text-sm font-bold text-content-muted">({row.was_trial ? t.trial : t.paid})</span></p>
                  {row.owner_email && <p dir="ltr" className="text-sm font-bold text-content-muted text-start">{row.owner_email}</p>}
                  <p className="text-sm font-bold text-content-muted">{t.keptUntil}: {day(row.data_kept_until)} · {t.deleteBy}: {day(row.delete_by)}</p>
                  <p className={`text-sm font-black ${step === 'wait' ? 'text-content-muted' : late ? 'text-danger' : 'text-warning'}`}>
                    {step === 'wait' ? t.notYet : late ? t.late(-row.days_to_deadline) : t.left(row.days_to_deadline)}
                  </p>
                  {step === 'review' && <p className="text-sm font-black text-danger">{t.review}</p>}
                </div>
                {step === 'trash' && <button type="button" onClick={() => open(row, 'trash')} className={`${BUTTON} border-2 border-border bg-surface text-content`}>{t.trash}</button>}
                {step === 'export' && <button type="button" disabled={busy} onClick={() => run(() => exportTenantData(row.tenant_id, row.name))} className={`${BUTTON} border-2 border-border bg-surface text-content`}>{t.export}</button>}
                {step === 'delete' && <button type="button" onClick={() => open(row, 'delete')} className={`${BUTTON} bg-danger text-white`}>{t.del}</button>}
              </li>
            );
          })}
        </ul>
      )}

      {asking && (
        <DialogFrame onClose={() => setAsking(null)} labelledBy="due-deletion-confirm" dir={lang === 'en' ? 'ltr' : 'rtl'}
          overlayClassName="flex items-center justify-center p-4"
          panelClassName="w-full max-w-md space-y-4 rounded-3xl border border-border bg-surface p-6 shadow-2xl">
          <h4 id="due-deletion-confirm" className="text-lg font-black text-content">{asking.step === 'trash' ? t.trash : t.del}</h4>
          <p className="text-sm font-bold leading-relaxed text-content">{asking.step === 'trash' ? t.trashNote : t.deleteNote}</p>
          <label className="block space-y-2 text-sm font-black text-content">
            <span>{t.typeName(asking.row.name)}</span>
            <input type="text" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off"
              className="min-h-12 w-full rounded-xl border-2 border-border bg-surface px-3 text-base font-bold text-content" />
          </label>
          {failed && <p role="alert" className="text-sm font-black text-danger">{t.failed}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={busy || typed !== asking.row.name} onClick={confirm}
              className={`${BUTTON} flex-1 ${asking.step === 'delete' ? 'bg-danger text-white' : 'bg-brand text-white'}`}>
              {asking.step === 'trash' ? t.confirmTrash : t.confirmDelete}
            </button>
            <button type="button" onClick={() => setAsking(null)} className={`${BUTTON} flex-1 border-2 border-border bg-surface text-content`}>{t.cancel}</button>
          </div>
        </DialogFrame>
      )}
    </section>
  );
}
