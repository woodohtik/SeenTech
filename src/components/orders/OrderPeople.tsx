import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as XLSX from 'xlsx';
import { Download, FileUp, Plus, Printer, Trash2, Users } from 'lucide-react';
import { cn } from '../../lib/utils';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { PeopleLabelSheet } from '../printing/PeopleLabelSheet';
import { printLabels, readLabelSize } from '../../utils/labelPrint';
import { PEOPLE_TEMPLATE_HEADER, parsePeopleRows, peopleSizeCheck, type PersonRow } from '../../utils/orderPeople';
import type { SizeCell } from '../../utils/sizeMatrix';

interface Person extends PersonRow { id: string; delivered: boolean; sort: number }

/**
 * An order's people (seen-open-verticals-task.md, wave 3, item 4; optional):
 * name, size, the embroidered name, department -- typed in or imported from
 * Excel (a template to fill), a label per piece, and ticked off at delivery.
 * A size whose people and pieces differ is shown.
 */
export function OrderPeople({ order, canEdit, canDeliver }: { order: any; canEdit: boolean; canDeliver: boolean }) {
  const { t, i18n } = useTranslation();
  const { success, handleError, error: toastError } = useToast();
  const [people, setPeople] = useState<Person[]>([]);
  const [draft, setDraft] = useState<PersonRow>({ name: '', size: '', embroidered_name: '', department: '' });
  const file = useRef<HTMLInputElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const tenantId = order.tenantId || order.tenant_id;

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('order_people').select('id, name, size, embroidered_name, department, delivered, sort').eq('order_id', order.id).order('sort');
    if (!error) setPeople((data || []) as Person[]);
  }, [order.id]);
  useEffect(() => { void load(); }, [load]);

  const insert = async (rows: PersonRow[]) => {
    if (!rows.length) return;
    const start = people.reduce((m: number, p) => Math.max(m, p.sort), 0) + 1;
    const { error } = await supabase.from('order_people').insert(rows.map((r, i) => ({
      tenant_id: tenantId, order_id: order.id, name: r.name.trim(), size: r.size?.trim() || null,
      embroidered_name: r.embroidered_name?.trim() || null, department: r.department?.trim() || null, sort: start + i,
    })));
    if (error) throw error;
    await load();
  };

  const add = async () => {
    if (!draft.name.trim()) return;
    try { await insert([draft]); setDraft({ name: '', size: '', embroidered_name: '', department: '' }); } catch (e) { handleError(e); }
  };

  const importFile = async (f: File) => {
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
      const rows = parsePeopleRows(raw);
      if (!rows.length) { toastError(t('orders.people.import_empty')); return; }
      await insert(rows);
      success(t('orders.people.imported', { count: rows.length }));
    } catch (e) { handleError(e); }
  };

  const template = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([PEOPLE_TEMPLATE_HEADER]), 'people');
    XLSX.writeFile(wb, `${t('orders.people.template_file')}.xlsx`);
  };

  const toggle = async (p: Person) => {
    const delivered = !p.delivered;
    setPeople((list) => list.map((x) => (x.id === p.id ? { ...x, delivered } : x)));
    const { error } = await supabase.from('order_people').update({ delivered, delivered_at: delivered ? new Date().toISOString() : null }).eq('id', p.id);
    if (error) { setPeople((list) => list.map((x) => (x.id === p.id ? { ...x, delivered: !delivered } : x))); handleError(error); }
  };

  const remove = async (p: Person) => {
    const { error } = await supabase.from('order_people').delete().eq('id', p.id);
    if (error) handleError(error); else setPeople((list) => list.filter((x) => x.id !== p.id));
  };

  const print = async () => {
    if (!sheet.current) return;
    const ok = await printLabels(sheet.current.innerHTML, readLabelSize(), i18n.dir() === 'rtl' ? 'rtl' : 'ltr');
    if (!ok) toastError(t('inventory.labels.print_failed'));
  };

  const matrix: SizeCell[] = (order.items || []).flatMap((i: any) => (Array.isArray(i.attributes?.size_matrix) ? i.attributes.size_matrix : []));
  const gaps = people.length ? peopleSizeCheck(people, matrix) : [];
  const delivered = people.filter((p) => p.delivered).length;
  const input = 'w-full h-11 px-3 rounded-xl border border-border bg-surface text-sm text-content';

  return (
    <section className="p-6 rounded-3xl border-2 border-border bg-surface space-y-3" data-testid="order-people">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-black text-content flex items-center gap-2"><Users size={18} className="text-brand" aria-hidden="true" />{t('orders.people.title')}</h3>
        {people.length > 0 && <span className="text-sm font-bold text-content-muted" data-testid="people-delivered">{t('orders.people.delivered_count', { done: delivered, count: people.length })}</span>}
      </div>
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => file.current?.click()} className="min-h-11 px-4 rounded-xl border border-border text-sm font-bold text-content inline-flex items-center gap-2">
            <FileUp size={16} aria-hidden="true" />{t('orders.people.import')}
          </button>
          <input ref={file} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label={t('orders.people.import')}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ''; }} />
          <button type="button" onClick={template} className="min-h-11 px-4 rounded-xl border border-border text-sm font-bold text-content inline-flex items-center gap-2">
            <Download size={16} aria-hidden="true" />{t('orders.people.template')}
          </button>
          {people.length > 0 && (
            <button type="button" onClick={() => void print()} className="min-h-11 px-4 rounded-xl border border-border text-sm font-bold text-content inline-flex items-center gap-2">
              <Printer size={16} aria-hidden="true" />{t('orders.people.labels', { count: people.length })}
            </button>
          )}
        </div>
      )}
      {gaps.length > 0 && (
        <p className="text-sm font-bold text-warning" data-testid="people-size-gaps">
          {t('orders.people.size_gaps')} {gaps.map((g) => `${g.size}: ${g.people}/${g.ordered}`).join(' · ')}
        </p>
      )}
      {people.length === 0 && <p className="text-sm text-content-muted">{t('orders.people.none')}</p>}
      {people.length > 0 && (
        <ul className="space-y-1 max-h-96 overflow-y-auto">
          {people.map((p) => (
            <li key={p.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 px-3 py-1.5 rounded-xl border', p.delivered ? 'border-success/40 bg-success/5' : 'border-border')}>
              <label className="flex items-center gap-2 min-h-11 cursor-pointer flex-1 min-w-0">
                <input type="checkbox" checked={p.delivered} disabled={!canDeliver} onChange={() => void toggle(p)} className="w-5 h-5 accent-brand"
                  aria-label={t('orders.people.tick', { name: p.name })} />
                <span className="font-bold text-content truncate">{p.name}</span>
                {p.size && <bdi className="text-sm font-black text-brand" dir="ltr">{p.size}</bdi>}
                {p.embroidered_name && <span className="text-sm text-content-muted truncate">«{p.embroidered_name}»</span>}
                {p.department && <span className="text-sm text-content-muted truncate">{p.department}</span>}
              </label>
              {canEdit && (
                <button type="button" onClick={() => void remove(p)} aria-label={t('common.delete')}
                  className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl text-content-muted hover:text-danger"><Trash2 size={16} aria-hidden="true" /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <div className="grid grid-cols-2 main-720:grid-cols-5 gap-2 pt-2 border-t border-border">
          <input aria-label={t('orders.people.name')} placeholder={t('orders.people.name')} value={draft.name} maxLength={120} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={`${input} col-span-2 main-720:col-span-1`} />
          <input aria-label={t('orders.people.size')} placeholder={t('orders.people.size')} value={draft.size || ''} maxLength={20} dir="ltr" onChange={(e) => setDraft({ ...draft, size: e.target.value.toUpperCase() })} className={input} />
          <input aria-label={t('orders.people.embroidered')} placeholder={t('orders.people.embroidered')} value={draft.embroidered_name || ''} maxLength={60} onChange={(e) => setDraft({ ...draft, embroidered_name: e.target.value })} className={input} />
          <input aria-label={t('orders.people.department')} placeholder={t('orders.people.department')} value={draft.department || ''} maxLength={80} onChange={(e) => setDraft({ ...draft, department: e.target.value })} className={input} />
          <button type="button" onClick={() => void add()} disabled={!draft.name.trim()}
            className="min-h-11 px-4 rounded-xl bg-brand text-white text-sm font-bold inline-flex items-center justify-center gap-1 disabled:opacity-50"><Plus size={14} aria-hidden="true" />{t('orders.people.add')}</button>
        </div>
      )}
      {/* The labels as they print (hidden; their markup goes to the label pages). */}
      <div className="hidden" aria-hidden="true">
        <PeopleLabelSheet ref={sheet} labels={people.map((p) => ({ key: p.id, orderNumber: order.orderNumber ?? order.order_number ?? '', name: p.name, size: p.size, embroidered: p.embroidered_name, department: p.department }))} />
      </div>
    </section>
  );
}
