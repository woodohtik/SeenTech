import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ClipScene } from '../types';
import { MiniButton, MiniCard, MiniDropdown, MiniInput, MiniPill, MiniRow, MiniScreen, MiniTabs, MiniTop, Num } from '../mini';

// «الطلبات» (seen-help-clips-task.md, phase 1): the tabs, the status, the search, then an order handed over.
// The words are the screen's own: «الجارية» / «المنتهية», «كل الحالات», the search's line, «تم التسليم».
type S = { ring: boolean; drop: boolean; ready: boolean; q: boolean; flash: boolean; delivered: boolean };

function Scene({ s }: { s: S }) {
  const { t } = useTranslation();
  const rows = [
    { n: 165, name: t('help.clips.demo.c1'), pill: <MiniPill tone="info">{t('common.status_sewing')}</MiniPill>, ready: false },
    { n: 166, name: t('help.clips.demo.c2'), pill: <MiniPill tone="warning">{t('common.status_cutting')}</MiniPill>, ready: false },
    { n: 167, name: t('help.clips.demo.c3'), pill: s.delivered ? <MiniPill tone="brand">{t('common.status_delivered')}</MiniPill> : <MiniPill tone="success">{t('common.status_ready')}</MiniPill>, ready: true },
  ].filter((r) => (!s.ready && !s.q) || r.ready); // the search finds «محمد الدوسري», who is the one ready
  return (
    <MiniScreen>
      <MiniTop title={t('common.orders')}><MiniButton primary>{t('orders.new_order')}</MiniButton></MiniTop>
      <div className="flex items-center gap-1.5 px-2.5">
        <MiniTabs k="tabs" ring={s.ring} items={[{ label: t('orders.active_orders'), on: true }, { label: t('orders.completed_orders') }]} />
        <MiniInput k="status" caret focus={s.drop} value={s.ready ? t('common.status_ready') : ''} placeholder={t('orders.all_statuses')} className="w-[104px]" />
      </div>
      <div className="px-2.5 py-1.5"><MiniInput k="q" focus={s.q} typed value={s.q ? t('help.clips.demo.search') : ''} placeholder={t('orders.search_placeholder')} /></div>
      <MiniCard className="mx-2.5">
        {rows.map((r) => (
          <MiniRow key={r.n} k={`r${r.n}`} flash={r.n === 167 && s.flash} className="grid-cols-[36px_1fr_auto]">
            <b><Num>#{r.n}</Num></b><span className="truncate">{r.name}</span>{r.pill}
          </MiniRow>
        ))}
      </MiniCard>
      <MiniDropdown open={s.drop} className="end-2.5 top-[52px] w-[120px]" items={[
        { label: t('orders.all_statuses') },
        { label: t('common.status_cutting') },
        { label: t('common.status_sewing') },
        { label: t('common.status_ready'), hl: true },
      ]} />
    </MiniScreen>
  );
}

const scene: ClipScene<S> = {
  initial: { ring: false, drop: false, ready: false, q: false, flash: false, delivered: false },
  steps: [
    { at: 'tabs', capKey: 'help.clips.orders.s1', state: { ring: true } },
    { at: 'status', click: true, capKey: 'help.clips.orders.s2', state: { ring: false, drop: true }, then: [{ after: 700, state: { drop: false, ready: true } }] },
    { at: 'q', click: true, capKey: 'help.clips.orders.s3', state: { q: true } },
    { at: 'r167', click: true, capKey: 'help.clips.orders.s4', state: { flash: true }, then: [{ after: 700, state: { delivered: true } }] },
  ],
  Scene,
};
export default scene;
