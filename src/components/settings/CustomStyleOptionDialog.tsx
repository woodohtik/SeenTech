import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogFrame } from '../ui/DialogFrame';
import { isAllowedImageFile } from '../../lib/imageValidation';
import { compressForVariant } from '../../lib/compressImage';
import { uploadStyleOptionImage } from '../../lib/styleOptionImages';
import type { StyleOptionNames } from './styleOptionsEditor';

/**
 * «خيار جديد» (seen-measurement-templates-task.md, phase 5): the shop's own
 * tailoring option -- its Arabic name (required), English and Urdu (the
 * printed sheet), and a picture (optional; without one, the group's drawing).
 */
export default function CustomStyleOptionDialog({ tenantId, groupName, busy, error, onClose, onAdd, onError }: {
  tenantId: string;
  groupName: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onAdd: (names: StyleOptionNames, imageUrl: string | null) => void;
  onError: (message: string | null) => void;
}) {
  const { t } = useTranslation();
  const [names, setNames] = useState<StyleOptionNames>({ ar: '', en: '', ur: '' });
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const field = 'h-12 w-full rounded-[8px] border border-border bg-surface px-3 text-base text-content outline-none focus:border-brand';

  const submit = async () => {
    let imageUrl: string | null = null;
    if (file) {
      setUploading(true);
      try {
        if (!(await isAllowedImageFile(file))) throw new Error('not_image');
        imageUrl = await uploadStyleOptionImage(await compressForVariant(file), tenantId);
      } catch {
        setUploading(false);
        onError(t('settings_page.style_options.picture_failed'));
        return;
      }
      setUploading(false);
    }
    onAdd(names, imageUrl);
  };

  return (
    <DialogFrame onClose={onClose} labelledBy="custom-style-option-title" panelClassName="w-full max-w-md rounded-2xl bg-surface p-5 space-y-4">
      <h2 id="custom-style-option-title" className="text-lg font-bold text-content">{t('settings_page.style_options.new_title', { name: groupName })}</h2>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label className="block space-y-1 text-sm font-medium text-content">
          <span>{t('settings_page.measurement_templates.name_ar')} <span aria-hidden="true" className="text-danger">*</span></span>
          <input required maxLength={40} dir="rtl" className={field} value={names.ar} onChange={(e) => setNames({ ...names, ar: e.target.value })} />
        </label>
        <label className="block space-y-1 text-sm font-medium text-content">
          <span>{t('settings_page.measurement_templates.name_en')}</span>
          <input maxLength={40} dir="ltr" className={field} value={names.en} onChange={(e) => setNames({ ...names, en: e.target.value })} />
        </label>
        <label className="block space-y-1 text-sm font-medium text-content">
          <span>{t('settings_page.measurement_templates.name_ur')}</span>
          <input maxLength={40} dir="rtl" className={field} value={names.ur} onChange={(e) => setNames({ ...names, ur: e.target.value })} />
        </label>
        <label className="block space-y-1 text-sm font-medium text-content">
          <span>{t('settings_page.style_options.picture')}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-sm text-content"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <span className="block text-sm text-content-muted">{t('settings_page.style_options.picture_hint')}</span>
        </label>
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
        <div className="flex gap-2 pt-1">
          <button type="submit" disabled={busy || uploading} className="h-12 flex-1 rounded-[8px] bg-brand px-4 text-base font-semibold text-white disabled:opacity-50">
            {t('settings_page.style_options.add')}
          </button>
          <button type="button" onClick={onClose} className="h-12 rounded-[8px] border border-border px-4 text-base font-semibold text-content">{t('common.cancel')}</button>
        </div>
      </form>
    </DialogFrame>
  );
}
