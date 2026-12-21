import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import type { OfferScope } from '../../shared/offersEngine';
import type { OfferDraft, OfferRule } from '../../lib/offers/offerRules';
import { NumberField } from '../ui/NumberField';

/**
 * seen-promotional-offers-task.md, phase 6: the fields of the offer's kind
 * (X and Y, the tiers, the percentage or amount, the bundle, the minimum) and
 * of its scope. The checks are offerRules.validateOffer's.
 */
export const OFFER_FIELD = 'h-12 w-full rounded-[8px] border border-border bg-surface px-3 text-base text-content outline-none focus:border-brand';
const LABEL = 'block space-y-1 text-sm font-medium text-content';


function OfferNumberField({ label, value, onChange, step = '1', min = '0' }: { label: string; value: number | undefined | null; onChange: (n: number) => void; step?: string; min?: string }) {
  return (
    <label className={LABEL}>
      <span>{label}</span>
      {/* A NumberField: empty is NaN for validateOffer ("missing"); a number below min becomes min on leaving. */}
      <NumberField kind={step === '1' ? 'integer' : 'money'} min={Number(min)} className={OFFER_FIELD} value={Number.isNaN(value ?? NaN) ? null : value} onValueChange={(n) => onChange(n ?? NaN)} />
    </label>
  );
}

function ModeField({ rule, set }: { rule: OfferRule; set: (r: Partial<OfferRule>) => void }) {
  const { t } = useTranslation();
  return (
    <label className={LABEL}>
      <span>{t('settings_page.offers.mode')}</span>
      <select className={OFFER_FIELD} value={rule.mode ?? 'percent'} onChange={(e) => set({ mode: e.target.value as 'percent' | 'amount' })}>
        <option value="percent">{t('settings_page.offers.mode_percent')}</option>
        <option value="amount">{t('settings_page.offers.mode_amount')}</option>
      </select>
    </label>
  );
}

export function ScopeFields({ label, scope, onChange, garmentTypes, categories, allowAll = true }: {
  label: string; scope: OfferScope; onChange: (s: OfferScope) => void; garmentTypes: string[]; categories: string[]; allowAll?: boolean;
}) {
  const { t } = useTranslation();
  const id = React.useId();
  return (
    <div className="grid gap-3 main-640:grid-cols-2">
      <label className={LABEL}>
        <span>{label}</span>
        <select className={OFFER_FIELD} value={scope.kind} onChange={(e) => onChange({ kind: e.target.value as OfferScope['kind'] })}>
          <option value="tailoring">{t('settings_page.offers.scope.tailoring')}</option>
          <option value="products">{t('settings_page.offers.scope.products')}</option>
          <option value="services">{t('settings_page.offers.scope.services')}</option>
          {allowAll && <option value="all">{t('settings_page.offers.scope.all')}</option>}
        </select>
      </label>
      {scope.kind === 'tailoring' && (
        <label className={LABEL}>
          <span>{t('settings_page.offers.garment_type')}</span>
          <input list={`${id}-g`} maxLength={60} className={OFFER_FIELD} placeholder={t('settings_page.offers.garment_type_all')}
            value={scope.garmentType ?? ''} onChange={(e) => onChange({ ...scope, garmentType: e.target.value || null })} />
          <datalist id={`${id}-g`}>{garmentTypes.map((g) => <option key={g} value={g} />)}</datalist>
        </label>
      )}
      {scope.kind === 'products' && (
        <label className={LABEL}>
          <span>{t('settings_page.offers.category')}</span>
          <input list={`${id}-c`} maxLength={60} dir="auto" className={OFFER_FIELD} placeholder={t('settings_page.offers.category_all')}
            value={scope.categoryKey ?? ''} onChange={(e) => onChange({ ...scope, categoryKey: e.target.value || null })} />
          <datalist id={`${id}-c`}>{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
      )}
    </div>
  );
}

export function OfferKindFields({ draft, setRule, garmentTypes, categories }: {
  draft: OfferDraft; setRule: (r: Partial<OfferRule>) => void; garmentTypes: string[]; categories: string[];
}) {
  const { t } = useTranslation();
  const r = draft.rule;
  const grid = 'grid gap-3 main-640:grid-cols-3';
  switch (draft.kind) {
    case 'buy_x_get_y':
      return (
        <div className="space-y-3">
          <div className={grid}>
            <OfferNumberField label={t('settings_page.offers.buy_qty')} value={r.buyQty} min="1" onChange={(n) => setRule({ buyQty: n })} />
            <OfferNumberField label={t('settings_page.offers.get_qty')} value={r.getQty} min="1" onChange={(n) => setRule({ getQty: n })} />
            <OfferNumberField label={t('settings_page.offers.get_percent')} value={r.getPercent} min="1" onChange={(n) => setRule({ getPercent: n })} />
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-content">
            <input type="checkbox" className="h-5 w-5" checked={!!r.rewardScope}
              onChange={(e) => setRule({ rewardScope: e.target.checked ? { kind: 'products' } : null })} />
            <span>{t('settings_page.offers.reward_other')}</span>
          </label>
          {r.rewardScope && (
            <ScopeFields label={t('settings_page.offers.reward_scope')} scope={r.rewardScope} allowAll={false}
              onChange={(s) => setRule({ rewardScope: s })} garmentTypes={garmentTypes} categories={categories} />
          )}
        </div>
      );
    case 'quantity_tiers': {
      const tiers = r.tiers ?? [];
      const setTier = (i: number, p: Partial<{ minQty: number; percent: number }>) => setRule({ tiers: tiers.map((x, k) => (k === i ? { ...x, ...p } : x)) });
      return (
        <div className="space-y-2">
          {tiers.map((tier, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <OfferNumberField label={t('settings_page.offers.tier_qty')} value={tier.minQty} min="2" onChange={(n) => setTier(i, { minQty: n })} />
              <OfferNumberField label={t('settings_page.offers.tier_percent')} value={tier.percent} min="1" onChange={(n) => setTier(i, { percent: n })} />
              <button type="button" aria-label={t('settings_page.offers.tier_remove')} disabled={tiers.length <= 1}
                onClick={() => setRule({ tiers: tiers.filter((_, k) => k !== i) })}
                className="inline-flex h-12 w-12 items-center justify-center rounded-[8px] border border-border text-content disabled:opacity-40"><Trash2 size={18} /></button>
            </div>
          ))}
          {tiers.length < 10 && (
            <button type="button" onClick={() => setRule({ tiers: [...tiers, { minQty: (tiers[tiers.length - 1]?.minQty ?? 1) + 2, percent: 10 }] })}
              className="inline-flex min-h-11 items-center gap-1 rounded-[8px] px-2 text-sm font-semibold text-brand"><Plus size={16} />{t('settings_page.offers.tier_add')}</button>
          )}
        </div>
      );
    }
    case 'scope_discount':
      return (
        <div className="grid gap-3 main-640:grid-cols-2">
          <ModeField rule={r} set={setRule} />
          <OfferNumberField label={r.mode === 'amount' ? t('settings_page.offers.value_amount_each') : t('settings_page.offers.value_percent')}
            value={r.value} step="0.01" onChange={(n) => setRule({ value: n })} />
        </div>
      );
    case 'bundle_price':
      return (
        <div className="grid gap-3 main-640:grid-cols-2">
          <OfferNumberField label={t('settings_page.offers.bundle_qty')} value={r.bundleQty} min="2" onChange={(n) => setRule({ bundleQty: n })} />
          <OfferNumberField label={t('settings_page.offers.bundle_price')} value={r.bundlePrice} step="0.01" onChange={(n) => setRule({ bundlePrice: n })} />
        </div>
      );
    case 'order_threshold':
      return (
        <div className={grid}>
          <OfferNumberField label={t('settings_page.offers.min_amount')} value={r.minAmount} step="0.01" onChange={(n) => setRule({ minAmount: n })} />
          <ModeField rule={r} set={setRule} />
          <OfferNumberField label={r.mode === 'amount' ? t('settings_page.offers.value_amount') : t('settings_page.offers.value_percent')}
            value={r.value} step="0.01" onChange={(n) => setRule({ value: n })} />
        </div>
      );
  }
}
