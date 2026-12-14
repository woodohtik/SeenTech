import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { clipDurationLabel, loadClipScene, type ClipId } from '../helpClips';
import type { ClipScene } from './types';

/** The clip's scene, once its code has come (it starts coming on the hover, before the clip opens). */
export function useClipScene(id: ClipId): ClipScene | null {
  const [scene, setScene] = useState<{ id: ClipId; scene: ClipScene } | null>(null);
  useEffect(() => {
    let live = true;
    loadClipScene(id).then((s) => { if (live) setScene({ id, scene: s }); }).catch(() => undefined);
    return () => { live = false; };
  }, [id]);
  return scene?.id === id ? scene.scene : null;
}

/** The head of a clip: its name, its length, and «إغلاق». */
export function ClipHead({ titleId, title, scene, onClose, big }: { titleId: string; title: string; scene: ClipScene | null; onClose: () => void; big?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="mb-2 flex items-center gap-2">
      <b id={titleId} className={cn('font-black text-content', big ? 'text-lg' : 'text-[15px]')}>{title}</b>
      {scene && <span dir="ltr" className="rounded-full bg-surface-muted px-2 py-0.5 text-sm text-content-muted">{clipDurationLabel(scene)}</span>}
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
