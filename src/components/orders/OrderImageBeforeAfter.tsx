import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { getOrderImageUrls, isStoredOrderImagePath } from '../../lib/orderImages';

export type ImageTag = 'before' | 'after';

/** The next tags when a photo's «قبل» / «بعد» is pressed: pressing the same one again clears it. */
export function nextImageTags(tags: Record<string, ImageTag>, path: string, tag: ImageTag): Record<string, ImageTag> {
  const next = { ...tags };
  if (next[path] === tag) delete next[path];
  else next[path] = tag;
  return next;
}

/**
 * Before and after (seen-open-verticals-task.md, wave 2, item 6): each of the
 * order's photos marked «قبل» (as the piece came in) or «بعد» (as it left).
 * Saved with set_order_image_tags; the photos themselves are as before.
 */
export function OrderImageBeforeAfter({ orderId, images, tags, canEdit }: {
  orderId: string;
  images: string[] | null | undefined;
  tags: Record<string, ImageTag> | null | undefined;
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const { handleError } = useToast();
  const paths = (images || []).filter(isStoredOrderImagePath);
  const [current, setCurrent] = useState<Record<string, ImageTag>>(tags || {});
  const [links, setLinks] = useState<Record<string, string>>({});
  const key = paths.join('|');
  useEffect(() => { setCurrent(tags || {}); }, [tags]);
  useEffect(() => {
    if (!paths.length) return;
    let alive = true;
    getOrderImageUrls(paths).then((got) => { if (alive) setLinks(got); }).catch(() => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!paths.length) return null;

  const press = async (path: string, tag: ImageTag) => {
    const previous = current;
    const next = nextImageTags(current, path, tag);
    setCurrent(next);
    const { error } = await supabase.rpc('set_order_image_tags', { p_order_id: orderId, p_tags: next });
    if (error) { setCurrent(previous); handleError(error); }
  };

  return (
    <div className="space-y-2" data-testid="order-image-before-after">
      <p className="text-sm font-bold text-content">{t('orders.images.before_after')}</p>
      <ul className="grid grid-cols-1 main-640:grid-cols-2 gap-2">
        {paths.map((path, i) => (
          <li key={path} className="flex items-center gap-3 p-2 rounded-xl border border-border">
            {links[path]
              ? <img src={links[path]} alt="" className="w-14 h-14 rounded-lg object-cover shrink-0" referrerPolicy="no-referrer" />
              : <span className="w-14 h-14 rounded-lg bg-surface-muted shrink-0" aria-hidden="true" />}
            <span className="text-sm font-bold text-content-muted">{t('orders.images.photo_n', { n: i + 1 })}</span>
            <span className="ms-auto flex gap-1">
              {(['before', 'after'] as const).map((tag) => (
                <button key={tag} type="button" disabled={!canEdit} aria-pressed={current[path] === tag}
                  onClick={() => void press(path, tag)}
                  className={cn('min-h-11 min-w-11 px-3 rounded-xl border-2 text-sm font-bold disabled:cursor-default',
                    current[path] === tag ? 'border-brand bg-brand/10 text-brand' : 'border-border text-content')}>
                  {t(`orders.images.${tag}`)}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
