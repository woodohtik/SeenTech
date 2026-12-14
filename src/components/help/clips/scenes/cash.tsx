import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ClipScene } from '../types';
import { MiniButton, MiniCard, MiniKpi, MiniPill, MiniRow, MiniScreen, MiniTop, Num } from '../mini';

// «الصندوق والفواتير» (seen-help-clips-task.md, phase 1): a cashier's day -- «افتح الوردية», a cash payment of an
// order goes into the drawer by itself, «حركة الدرج النقدية» for what comes out, then «إغلاق الوردية» and the count.
type S = { open: boolean; ring: boolean; paid: boolean; out: boolean; closing: boolean };

const bare = (label: string) => label.replace(/[:：]\s*$/, '');

function Scene({ s }: { s: S }) {
  const { t } = useTranslation();
  const expected = 200 + (s.paid ? 50 : 0) - (s.out ? 20 : 0);
  return (
    <MiniScreen>
      <MiniTop title={t('common.cash_and_invoices')}>
        {s.open && <MiniButton k="move">{t('sales.cash_operations')}</MiniButton>}
        <MiniButton k="shift" primary>{s.open ? t('sales.close_shift') : t('sales.open_shift_here')}</MiniButton>
      </MiniTop>
      <div className="grid gap-1.5 px-2.5">
        <MiniKpi items={[
          { label: t('sales.opening_balance'), value: <Num>{s.open ? '200.00' : '0.00'}</Num> },
          { k: 'expected', ring: s.ring, label: bare(t('shift_closing.expected_cash')), value: <Num>{s.open ? expected.toFixed(2) : '0.00'}</Num> },
          { label: t('sales.cash_drawer'), value: s.open ? t('sales.active_shift') : '—', tone: s.open ? 'success' : undefined },
        ]} />
        {!s.closing ? (
          <MiniCard>
            <MiniRow className="grid-cols-[1fr_70px] text-content-muted"><span>{t('sales.cash_operations')}</span><span /></MiniRow>
            {s.paid && <MiniRow className="grid-cols-[1fr_70px]"><span>{t('help.clips.demo.payment_row')} <Num>#167</Num></span><b className="text-success"><Num>+50.00</Num></b></MiniRow>}
            {s.out && <MiniRow className="grid-cols-[1fr_70px]"><span>{t('help.clips.demo.expense')}</span><b className="text-danger"><Num>-20.00</Num></b></MiniRow>}
          </MiniCard>
        ) : (
          <MiniCard className="grid gap-1.5 p-1.5">
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div><div className="text-[9px] text-content-muted">{bare(t('shift_closing.expected_cash'))}</div><b><Num>230.00</Num></b></div>
              <div><div className="text-[9px] text-content-muted">{t('shift_closing.actual_cash_label')}</div><b><Num>230.00</Num></b></div>
              <div><div className="text-[9px] text-content-muted">{bare(t('shift_closing.discrepancy'))}</div><b className="text-success"><Num>0.00</Num></b></div>
            </div>
            <span className="mx-auto"><MiniPill tone="success">{t('shift_closing.match_status')}</MiniPill></span>
          </MiniCard>
        )}
      </div>
    </MiniScreen>
  );
}

const scene: ClipScene<S> = {
  initial: { open: false, ring: false, paid: false, out: false, closing: false },
  steps: [
    { at: 'shift', click: true, capKey: 'help.clips.cash.s1', state: { open: true } },
    { at: 'expected', capKey: 'help.clips.cash.s2', state: { ring: true, paid: true } },
    { at: 'move', click: true, capKey: 'help.clips.cash.s3', state: { ring: false, out: true } },
    { at: 'shift', click: true, capKey: 'help.clips.cash.s4', ms: 2900, state: { closing: true } },
  ],
  Scene,
};
export default scene;
