import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cn } from '../../../lib/utils';
import type { ClipId } from '../helpClips';
import { clipDurationLabel, loadClip, type ClipEntry } from './manifest';

/** The clip's entry in the manifest, once it has come (it starts coming on the hover, before the clip opens). */
export function useClip(id: ClipId): ClipEntry | null {
  const [clip, setClip] = useState<{ id: ClipId; clip: ClipEntry } | null>(null);
  useEffect(() => {
    let live = true;
    loadClip(id).then((c) => { if (live) setClip({ id, clip: c }); }).catch(() => undefined);
    return () => { live = false; };
  }, [id]);
  return clip?.id === id ? clip.clip : null;
}

/** The head of a clip: its name, its length, and «إغلاق». */
export function ClipHead({ titleId, title, clip, onClose, big }: { titleId: string; title: string; clip: ClipEntry | null; onClose: () => void; big?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="mb-2 flex items-center gap-2">
      <b id={titleId} className={cn('font-black text-content', big ? 'text-lg' : 'text-[15px]')}>{title}</b>
      {clip && <span dir="ltr" className="rounded-full bg-surface-muted px-2 py-0.5 text-sm text-content-muted">{clipDurationLabel(clip.duration)}</span>}
      <button
        type="button"
        onClick={onClose}
        aria-label={t('help.clips.close')}
        className={cn('ms-auto grid place-items-center rounded-lg text-content-muted hover:bg-surface-muted hover:text-content focus:outline-none focus-visible:ring-2 focus-visible:ring-brand', big ? 'size-11' : 'size-8')}
      >
        <X size={18} />
      </button>
    </div>
  );
}
