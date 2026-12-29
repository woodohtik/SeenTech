/**
 * The parts of «إضافة عميل» / «تعديل بيانات العميل» around its measurements
 * (seen-customer-page-no-scroll-task.md, phase 2): the strip under the top
 * line (the name, the mobile and «بيانات المنشأة»), the windows of what has no
 * room on a page that never scrolls (the organisation; the notes with
 * «بيانات تجريبية»), the top line's icons, and the preferences' box folded.
 *
 * The windows' fields are the form's own (registered on it, kept mounted
 * while closed): the save reads them as before.
 */
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, Link2Off, PanelLeftOpen, PanelRightOpen, Ruler, Scissors, StickyNote } from 'lucide-react';
import { Icon } from '../ui/Icon';
import type { UseFormReturn } from 'react-hook-form';
import { IconInput } from '../ui/IconInput';
import { NationalAddressFields } from './NationalAddressFields';
import { nationalAddressFrom, type NationalAddressForm } from '../../shared/nationalAddress';
import { VoiceMicButton } from '../ui/VoiceMicButton';
import { OrderWindow } from '../orders/form/OrderWindow';
import { inputClass, stripLabelClass } from '../orders/form/formClasses';
import { ORDER_FIT_CARD } from '../orders/OrderPageHeader';
import { formatSaudiPhone } from '../../utils/phoneUtils';
import { cn } from '../../lib/utils';

type Form = Pick<UseFormReturn<any>, 'register' | 'setValue' | 'getValues' | 'watch' | 'formState'>;
const ICON = 'relative grid size-12 shrink-0 place-items-center rounded-xl border border-border bg-surface text-content hover:border-brand hover:text-brand';

/** The preferences' box folded or not, kept per employee on this device; open the first time. */
export function useSideFolded(staffId: string | undefined): [boolean, (folded: boolean) => void] {
  const key = `seen.customerPage.sideFolded.${staffId ?? 'me'}`;
  const [folded, setFolded] = useState(() => {
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  });
  const set = (next: boolean) => {
    setFolded(next);
    try { localStorage.setItem(key, next ? '1' : '0'); } catch { /* private mode: for this visit only */ }
  };
  return [folded, set];
}

/** The name, the mobile and «بيانات المنشأة»: one line from 900px, under each other below it. */
export function CustomerStrip({ form, wide, voice, onOrg }: { form: Form; wide: boolean; voice: boolean; onOrg: () => void }) {
  const { t } = useTranslation();
  const { register, setValue, watch, formState: { errors } } = form;
  const company = String(watch('companyName') ?? '').trim();
  const orgError = !!(errors.companyName || errors.trn);
  return (
    <section aria-label={t('customers.customer_data')} data-customer-strip=""
      className={cn(ORDER_FIT_CARD, 'grid shrink-0 items-end gap-2 p-2.5 min-[900px]:gap-3 min-[900px]:p-3', wide ? 'grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]' : 'grid-cols-1')}>
      <div className="min-w-0">
        <label htmlFor="customer-name" className={cn(stripLabelClass, 'mb-1')}>{t('login.full_name')} <span className="text-danger">*</span></label>
        <IconInput id="customer-name" {...register('name')} error={errors.name?.message as string | undefined} className="h-12"
          endIcon={voice ? <VoiceMicButton onResult={(text) => setValue('name', text, { shouldDirty: true })} /> : undefined} />
      </div>
      <div className="min-w-0">
        <label htmlFor="customer-phone" className={cn(stripLabelClass, 'mb-1')}>{t('onboarding.fields.phone')} <span className="text-danger">*</span></label>
        <IconInput id="customer-phone" {...register('phone', { onBlur: (e) => setValue('phone', formatSaudiPhone(e.target.value)) })}
          dir="ltr" inputMode="tel" error={errors.phone?.message as string | undefined} className="h-12" />
      </div>
      <button type="button" onClick={onOrg} aria-haspopup="dialog" data-customer-org=""
        className={cn('flex h-12 min-w-0 items-center justify-center gap-2 rounded-xl border border-dashed px-4 text-sm font-bold hover:border-brand hover:text-brand',
          orgError ? 'border-danger text-danger' : company ? 'border-brand/40 text-content' : 'border-content-muted/50 text-content-muted')}>
        <Building2 size={18} aria-hidden="true" className="shrink-0" />
        <span className="truncate">{company || t('customers.fit.org_button')}</span>
        {!company && <span className="shrink-0 font-medium opacity-70">({t('customers.fit.org_optional')})</span>}
      </button>
    </section>
  );
}

/**
 * «بيانات المنشأة»: the organisation's name, VAT number, CR and national address
 * (seen-b2b-tax-invoice-official-task.md, phase 1 item 4), all optional here; a tax
 * invoice for a business asks for the missing ones at the sale.
 */
export function CustomerOrgWindow({ form, open, onClose }: { form: Form; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { register, setValue, watch, formState: { errors } } = form;
  const address = (watch('nationalAddress') as NationalAddressForm | undefined) ?? nationalAddressFrom(null);
  return (
    <OrderWindow open={open} onClose={onClose} title={t('customers.fit.org_title')} keepMounted name="org">
      <div className="space-y-2">
        <label htmlFor="customer-company-name" className="text-sm font-bold text-content-muted">{t('customers.company_name_full')} <span className="text-sm opacity-70">({t('common.optional')})</span></label>
        <IconInput id="customer-company-name" type="text" {...register('companyName')} placeholder={t('customers.b2b_invoice_note')}
          error={errors.companyName?.message as string | undefined} />
      </div>
      <div className="space-y-2">
        <label htmlFor="customer-trn" className="text-sm font-bold text-content-muted">{t('customers.trn_company')} <span className="text-sm opacity-70">({t('common.optional')})</span></label>
        <IconInput id="customer-trn" type="text" inputMode="numeric" maxLength={15} {...register('trn')}
          onChange={(e) => setValue('trn', e.target.value.replace(/\D/g, '').slice(0, 15), { shouldValidate: true })}
          dir="ltr" placeholder={t('common.trn_placeholder')} error={errors.trn?.message as string | undefined} />
      </div>
      <div className="space-y-2">
        <label htmlFor="customer-cr" className="text-sm font-bold text-content-muted">{t('customers.cr_number')} <span className="text-sm opacity-70">({t('common.optional')})</span></label>
        <IconInput id="customer-cr" type="text" inputMode="numeric" maxLength={10} {...register('crNumber')} dir="ltr"
          onChange={(e) => setValue('crNumber', e.target.value.replace(/\D/g, '').slice(0, 10), { shouldDirty: true })} />
      </div>
      {/* Optional here: the sale asks for a missing part (B2BDataModal), so nothing is marked red on this page. */}
      <NationalAddressFields value={address} idPrefix="customer-address"
        onChange={(next) => setValue('nationalAddress', next, { shouldDirty: true })} />
    </OrderWindow>
  );
}

/** The notes (with the microphone where the browser has one) and «بيانات تجريبية». */
export function CustomerNotesFields({ form, voice, compact }: { form: Form; voice: boolean; compact?: boolean }) {
  const { t } = useTranslation();
  const { register, setValue, getValues } = form;
  return (
    <>
      <div className="relative">
        <label htmlFor="customer-notes" className={compact ? cn(stripLabelClass, 'mb-1') : 'sr-only'}>{t('customers.additional_notes')}</label>
        <textarea id="customer-notes" {...register('notes')} placeholder={compact ? undefined : t('customers.additional_notes')}
          className={cn(inputClass, 'resize-none pe-10', compact ? 'h-20' : 'h-40')} />
        {voice && (
          <div className={cn('absolute end-2', compact ? 'top-8' : 'top-2')}>
            <VoiceMicButton onResult={(text) => setValue('notes', [getValues('notes'), text].filter(Boolean).join(' '), { shouldDirty: true })} />
          </div>
        )}
      </div>
      <label htmlFor="isTest" data-test-tool="" className="flex min-h-12 shrink-0 cursor-pointer items-center gap-3 rounded-2xl border border-warning/20 bg-warning/10 p-3">
        <input type="checkbox" id="isTest" {...register('isTest')} className="h-5 w-5 rounded border-border text-brand focus:ring-brand" />
        <span className="flex items-center gap-2 text-sm font-bold text-warning"><Icon name="seen-chalk" size={16} />{t('common.test_data')}</span>
      </label>
    </>
  );
}

/** The top line's icons: the notes (a dot when there are some) and, editing a customer, the measurements link. */
export function CustomerTopIcons({ hasNotes, onNotes, link }: {
  hasNotes: boolean;
  /** Left out: the notes are on the page itself (an activity without measurements). */
  onNotes?: () => void;
  link?: { onSend?: () => void; onRevoke: () => void };
}) {
  const { t } = useTranslation();
  return (
    <div data-customer-icons="" className="flex shrink-0 items-center gap-1.5">
      {onNotes && (
        <button type="button" onClick={onNotes} aria-haspopup="dialog" data-customer-notes=""
          aria-label={[t('common.notes'), hasNotes ? t('orders.fit.has_notes') : ''].filter(Boolean).join(': ')} title={t('common.notes')} className={ICON}>
          <StickyNote size={18} aria-hidden="true" />
          {hasNotes && <span aria-hidden="true" className="absolute end-2 top-2 size-2 rounded-full bg-brand" />}
        </button>
      )}
      {link?.onSend && (
        <button type="button" onClick={link.onSend} aria-label={t('customers.send_measurements_link')} title={t('customers.send_measurements_link')} data-link-send="" className={ICON}>
          <Ruler size={18} aria-hidden="true" />
        </button>
      )}
      {link && (
        <button type="button" onClick={link.onRevoke} aria-label={t('customers.revoke_measurements_link')} title={t('customers.revoke_measurements_link')} data-link-revoke="" className={ICON}>
          <Link2Off size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** The preferences' box folded: a 56px strip, the page's height, that opens it back. */
export function CustomerSideStrip({ count, hasNotes, onOpen, sidePanelId }: { count: number; hasNotes: boolean; onOpen: () => void; sidePanelId: string }) {
  const { t, i18n } = useTranslation();
  const OpenIcon = i18n.language === 'en' ? PanelRightOpen : PanelLeftOpen;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-expanded="false"
      aria-controls={sidePanelId}
      aria-label={t('customers.style_prefs.open_side')}
      title={t('customers.style_prefs.open_side')}
      data-side-strip=""
      className={cn(ORDER_FIT_CARD, 'flex h-full min-h-0 w-14 flex-col items-center gap-3 overflow-hidden py-4 text-content-muted hover:border-brand/40 hover:text-brand')}
    >
      <OpenIcon size={20} aria-hidden="true" />
      <Scissors size={20} className="text-brand" aria-hidden="true" />
      <span aria-hidden="true" className="[writing-mode:vertical-rl] whitespace-nowrap text-sm font-bold text-content">{t('customers.style_prefs.title')}</span>
      {count > 0 && <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-brand px-1.5 text-sm font-bold text-white">{count}</span>}
      {hasNotes && <span title={t('customers.style_prefs.notes_written')}><StickyNote size={18} aria-hidden="true" /></span>}
    </button>
  );
}
