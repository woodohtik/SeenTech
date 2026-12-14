import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ClipScene } from '../types';
import { MiniButton, MiniInput, MiniLabel, MiniMeasures, MiniScreen, MiniToast, MiniTop, MiniWarn } from '../mini';

// «العملاء» (seen-help-clips-task.md, phase 1): a new customer, his name and phone, his measurements -- and the
// warning Seen gives for an unusual one («"الطول" غير معتاد», measurements.guard) -- then «حفظ بيانات العميل».
type S = { name: boolean; phone: boolean; len: '' | 'odd' | 'fixed'; warn: boolean; saved: boolean };

const MEASURES = ['58', '19', '52', '25'];

function Scene({ s }: { s: S }) {
  const { t } = useTranslation();
  const labels = [t('customers.length'), t('customers.shoulder'), t('customers.chest'), t('customers.sleeve')];
  return (
    <MiniScreen>
      <MiniTop title={t('pos.add_new_customer')} />
      <div className="grid gap-2 px-2.5">
        <div className="grid grid-cols-2 gap-1.5">
          <div><MiniLabel>{t('login.full_name')}</MiniLabel><MiniInput k="name" focus={s.name && !s.phone} typed value={s.name ? t('help.clips.demo.new_customer') : ''} /></div>
          <div><MiniLabel>{t('onboarding.fields.phone')}</MiniLabel><MiniInput focus={s.phone && !s.len} typed ltr value={s.phone ? '0550000101' : ''} /></div>
        </div>
        <MiniMeasures items={labels.map((label, i) => ({
          k: i === 0 ? 'len' : undefined,
          label,
          value: s.len === 'fixed' ? MEASURES[i] : i === 0 && s.len === 'odd' ? '3' : '',
          tone: i === 0 && s.len === 'odd' ? ('warning' as const) : undefined,
        }))} />
        <div className="flex min-h-[26px] items-center gap-1.5">
          <MiniWarn show={s.warn}>{t('measurements.guard.title', { name: t('customers.length') })}</MiniWarn>
          <MiniButton k="save" primary className="ms-auto h-[26px] px-2.5">{t('customers.save_customer')}</MiniButton>
        </div>
      </div>
      <MiniToast show={s.saved}>{t('customers.add_success')}</MiniToast>
    </MiniScreen>
  );
}

const scene: ClipScene<S> = {
  initial: { name: false, phone: false, len: '', warn: false, saved: false },
  steps: [
    { at: 'name', click: true, capKey: 'help.clips.customers.s1', state: { name: true }, then: [{ after: 1300, state: { phone: true } }] },
    { at: 'len', click: true, capKey: 'help.clips.customers.s2', state: { len: 'odd' }, then: [{ after: 400, state: { warn: true } }] },
    { at: 'len', click: true, capKey: 'help.clips.customers.s3', state: { warn: false, len: 'fixed' } },
    { at: 'save', click: true, capKey: 'help.clips.customers.s4', state: {}, then: [{ after: 300, state: { saved: true } }] },
  ],
  Scene,
};
export default scene;
