import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ClipScene } from '../types';
import { MiniButton, MiniCard, MiniChip, MiniDropdown, MiniInput, MiniLabel, MiniMeasures, MiniRow, MiniScreen, MiniTabs, MiniToast, MiniTop, Num } from '../mini';

// «طلب جديد» (seen-help-clips-task.md, phase 1): the customer (his measurements come with him), the piece and its
// price in «القطع», the amount paid and how in «التسليم والدفع», then «تأكيد وإنشاء الطلب». The words are the order page's own.
type S = { cust: boolean; drop: boolean; picked: boolean; measures: boolean; piece: boolean; pay: boolean; cash: boolean; saving: boolean; saved: boolean };

const MEASURES = ['58', '19', '52', '25'];

function Scene({ s }: { s: S }) {
  const { t } = useTranslation();
  const labels = [t('customers.length'), t('customers.shoulder'), t('customers.chest'), t('customers.sleeve')];
  return (
    <MiniScreen>
      <MiniTop title={t('orders.new_order_title')} />
      <div className="grid gap-1.5 px-2.5">
        <MiniInput k="cust" focus={s.cust && !s.picked} typed={!s.picked} value={s.picked ? t('help.clips.demo.c3') : s.cust ? t('help.clips.demo.search') : ''} placeholder={t('orders.customer_field.placeholder')} />
        <MiniMeasures items={labels.map((label, i) => ({ label, value: s.measures ? MEASURES[i] : '' }))} />
        <div className="flex items-center gap-1.5">
          <MiniTabs items={[{ k: 'tab-pieces', label: t('orders.fit.tab_pieces'), on: !s.pay }, { k: 'tab-pay', label: t('orders.fit.tab_pay'), on: s.pay }]} />
          {!s.pay && <MiniButton k="add" className="ms-auto">+ {t('orders.add_tailoring')}</MiniButton>}
        </div>
        <MiniCard>
          {!s.pay ? (
            <MiniRow k="piece" className="min-h-[30px] grid-cols-[1fr_auto]">
              <span className={s.piece ? 'text-content' : 'text-content-muted'}>{s.piece ? `${t('help.clips.demo.piece')} × 1` : t('orders.item_type_placeholder')}</span>
              <b><Num>{s.piece ? '150.00' : ''}</Num></b>
            </MiniRow>
          ) : (
            <div className="flex min-h-[30px] items-center gap-1 px-2">
              <MiniLabel>{t('orders.amount_paid')}</MiniLabel>
              <MiniInput focus={s.cash && !s.saving && !s.saved} ltr value={s.cash ? '50' : ''} placeholder="0" className="w-11 justify-center" />
              <MiniChip k="cash" on={s.cash}>{t('common.payment_methods.cash')}</MiniChip>
              <MiniChip>{t('orders.payment_network_card')}</MiniChip>
            </div>
          )}
        </MiniCard>
        <div className="flex">
          <MiniButton k="save" primary className="ms-auto h-[26px] px-2.5">{s.saving ? t('orders.saving') : t('orders.confirm_create_order')}</MiniButton>
        </div>
      </div>
      <MiniDropdown open={s.drop} className="start-2.5 top-[56px] w-[200px]" items={[
        { k: 'opt1', label: <>{t('help.clips.demo.c3')} · <Num>0550000103</Num></>, hl: s.picked },
        { label: <>{t('help.clips.demo.c4')} · <Num>0550000104</Num></> },
      ]} />
      <MiniToast show={s.saved}>{t('orders.saved_screen.title')}</MiniToast>
    </MiniScreen>
  );
}

const scene: ClipScene<S> = {
  initial: { cust: false, drop: false, picked: false, measures: false, piece: false, pay: false, cash: false, saving: false, saved: false },
  steps: [
    { at: 'cust', click: true, capKey: 'help.clips.new_order.s1', state: { cust: true }, then: [{ after: 600, state: { drop: true } }] },
    { at: 'opt1', click: true, capKey: 'help.clips.new_order.s2', state: { picked: true }, then: [{ after: 350, state: { drop: false, measures: true } }] },
    { at: 'add', click: true, capKey: 'help.clips.new_order.s3', state: { piece: true } },
    { at: 'tab-pay', click: true, capKey: 'help.clips.new_order.s4', state: { pay: true }, then: [{ after: 800, state: { cash: true } }] },
    { at: 'save', click: true, capKey: 'help.clips.new_order.s5', ms: 2900, state: { saving: true }, then: [{ after: 900, state: { saving: false, saved: true } }] },
  ],
  Scene,
};
export default scene;
