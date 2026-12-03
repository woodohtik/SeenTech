import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogFrame } from '../ui/DialogFrame';
import { formatCurrency } from '../../lib/utils';
import { draftFromTemplate, offerExample, OFFER_TEMPLATES, validateOffer, type OfferDraft, type OfferRule, type OfferTemplateKey } from '../../lib/offers/offerRules';
import { OFFER_FIELD, OfferKindFields, ScopeFields } from './OfferKindFields';

/**
 * seen-promotional-offers-task.md, phase 6: a new offer (from a ready-made
 * template) or an existing one -- its names, its kind's values, its scope,
 * its dates and branches, the licence number (question 11), and a live
 * example under the form.
 */
const LABEL = 'block space-y-1 text-sm font-medium text-content';

export default function OfferDialog({ initial, branches, garmentTypes, categories, busy, error, onClose, onSave }: {
  initial: OfferDraft | null;
  branches: { id: string; name: string }[];
  garmentTypes: string[];
  categories: string[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (d: OfferDraft) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<OfferDraft | null>(initial);
  const [tried, setTried] = useState(false);

  const pick = (key: OfferTemplateKey) => setDraft(draftFromTemplate(key, t(`settings_page.offers.templates.${key}`)));
  const set = (p: Partial<OfferDraft>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const setRule = (p: Partial<OfferRule>) => setDraft((d) => (d ? { ...d, rule: { ...d.rule, ...p } } : d));

  const errors = draft ? validateOffer(draft) : [];
  const example = draft ? offerExample(draft) : null;
  const pieces = draft?.kind === 'buy_x_get_y' || draft?.kind === 'bundle_price';
  const submit = () => {
    setTried(true);
    if (draft && !errors.length) onSave(draft);
  };

  return (
    <DialogFrame onClose={onClose} labelledBy="offer-dialog-title" overlayClassName="flex items-end main-640:items-center justify-center p-0 main-640:p-4"
      panelClassName="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-3xl main-640:rounded-3xl border border-border bg-surface p-5 space-y-4 shadow-2xl">
      <h2 id="offer-dialog-title" className="text-lg font-bold text-content">
        {initial ? t('settings_page.offers.edit_title') : t('settings_page.offers.new_title')}
      </h2>

      {!draft ? (
        <div className="space-y-2">
          <p className="text-sm text-content-muted">{t('settings_page.offers.pick_template')}</p>
          <div className="grid gap-2 main-640:grid-cols-2">
            {OFFER_TEMPLATES.map((tpl) => (
              <button key={tpl.key} type="button" onClick={() => pick(tpl.key)}
                className="min-h-14 rounded-[8px] border border-border px-3 py-2 text-start text-base font-semibold text-content hover:border-brand">
                {t(`settings_page.offers.templates.${tpl.key}`)}
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} className="h-12 rounded-[8px] border border-border px-4 text-base font-semibold text-content">{t('common.cancel')}</button>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <div className="grid gap-3 main-640:grid-cols-3">
            <label className={LABEL}>
              <span>{t('settings_page.offers.name_ar')} <span aria-hidden="true" className="text-danger">*</span></span>
              <input required maxLength={80} dir="rtl" className={OFFER_FIELD} value={draft.name_ar} onChange={(e) => set({ name_ar: e.target.value })} />
            </label>
            <label className={LABEL}>
              <span>{t('settings_page.offers.name_en')}</span>
              <input maxLength={80} dir="ltr" className={OFFER_FIELD} value={draft.name_en ?? ''} onChange={(e) => set({ name_en: e.target.value || null })} />
            </label>
            <label className={LABEL}>
              <span>{t('settings_page.offers.name_ur')}</span>
              <input maxLength={80} dir="rtl" className={OFFER_FIELD} value={draft.name_ur ?? ''} onChange={(e) => set({ name_ur: e.target.value || null })} />
            </label>
          </div>

          <OfferKindFields draft={draft} setRule={setRule} garmentTypes={garmentTypes} categories={categories} />
          <ScopeFields label={t('settings_page.offers.scope_label')} scope={draft.rule.scope} onChange={(s) => setRule({ scope: s })}
            garmentTypes={garmentTypes} categories={categories} />

          <div className="grid gap-3 main-640:grid-cols-3">
            <label className={LABEL}>
              <span>{t('settings_page.offers.starts_on')}</span>
              <input type="date" dir="ltr" required className={OFFER_FIELD} value={draft.starts_on} onChange={(e) => set({ starts_on: e.target.value })} />
            </label>
            <label className={LABEL}>
              <span>{t('settings_page.offers.ends_on')}</span>
              <input type="date" dir="ltr" className={OFFER_FIELD} value={draft.ends_on ?? ''} onChange={(e) => set({ ends_on: e.target.value || null })} />
            </label>
            {pieces && (
              <label className={LABEL}>
                <span>{t('settings_page.offers.max_uses')}</span>
                <input type="number" inputMode="numeric" min="1" dir="ltr" className={OFFER_FIELD} placeholder={t('settings_page.offers.max_uses_none')}
                  value={draft.rule.maxUses ?? ''} onChange={(e) => setRule({ maxUses: e.target.value === '' ? null : Number(e.target.value) })} />
              </label>
            )}
          </div>

          {branches.length > 1 && (
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium text-content">{t('settings_page.offers.branches')}</legend>
              <label className="flex min-h-11 items-center gap-2 text-sm text-content">
                <input type="checkbox" className="h-5 w-5" checked={!draft.branch_ids} onChange={(e) => set({ branch_ids: e.target.checked ? null : [] })} />
                <span>{t('settings_page.offers.branches_all')}</span>
              </label>
              {draft.branch_ids && branches.map((b) => (
                <label key={b.id} className="flex min-h-11 items-center gap-2 text-sm text-content">
                  <input type="checkbox" className="h-5 w-5" checked={draft.branch_ids!.includes(b.id)}
                    onChange={(e) => set({ branch_ids: e.target.checked ? [...draft.branch_ids!, b.id] : draft.branch_ids!.filter((x) => x !== b.id) })} />
                  <span>{b.name}</span>
                </label>
              ))}
            </fieldset>
          )}

          <label className={LABEL}>
            <span>{t('settings_page.offers.license_no')}</span>
            <input maxLength={60} dir="ltr" className={OFFER_FIELD} value={draft.license_no ?? ''} onChange={(e) => set({ license_no: e.target.value || null })} />
            <span className="block text-sm text-content-muted">{t('settings_page.offers.license_hint')}</span>
          </label>

          <p aria-live="polite" className="rounded-[8px] bg-surface-muted px-3 py-2 text-base text-content">
            {example
              ? t('settings_page.offers.example', { count: example.count, price: formatCurrency(example.price), before: formatCurrency(example.before), after: formatCurrency(example.after) })
              : t('settings_page.offers.example_none')}
          </p>

          {tried && errors.length > 0 && (
            <ul role="alert" className="list-disc space-y-1 ps-5 text-sm font-medium text-danger">
              {errors.map((k) => <li key={k}>{t(`settings_page.offers.errors.${k}`)}</li>)}
            </ul>
          )}
          {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={busy} className="h-12 flex-1 rounded-[8px] bg-brand px-4 text-base font-semibold text-white disabled:opacity-50">{t('common.save')}</button>
            <button type="button" onClick={onClose} className="h-12 rounded-[8px] border border-border px-4 text-base font-semibold text-content">{t('common.cancel')}</button>
          </div>
        </form>
      )}
    </DialogFrame>
  );
}
