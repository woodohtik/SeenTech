import { useEffect, useState } from 'react';
import StyleChoices from '../measurements/StyleChoices';
import type { TFunction } from 'i18next';
import { getOrderImageUrls, isStoredOrderImagePath } from '../../lib/orderImages';
import { additionsImages } from './additionsImages';
import { Icon } from '../ui/Icon';

/** An order line's tailoring block, moved from src/components/Orders.tsx; its options since seen-measurement-templates-task.md, phase 5. */
interface OrderLineTailoringProps {
  t: TFunction<"translation", undefined>;
  item: any;
}

/** The photos of the line's «إضافات أخرى», small, each opening in full (seen-order-inline-customer-task.md, item 15). */
function AdditionsThumbs({ paths, label }: { paths: string[]; label: string }) {
  const [links, setLinks] = useState<Record<string, string>>({});
  const key = paths.join('|');
  useEffect(() => {
    let alive = true;
    const stored = paths.filter(isStoredOrderImagePath);
    if (stored.length) getOrderImageUrls(stored).then((got) => { if (alive) setLinks(got); }).catch(() => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <div data-additions-photos="" role="group" aria-label={label} className="flex flex-wrap gap-1.5 ps-3.5">
      {paths.map((p) => {
        const src = isStoredOrderImagePath(p) ? links[p] : p;
        return src ? (
          <a key={p} href={src} target="_blank" rel="noreferrer" className="block size-11 overflow-hidden rounded-lg border border-border">
            <img src={src} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
          </a>
        ) : <span key={p} className="block size-11 rounded-lg border border-border bg-surface-muted" />;
      })}
    </div>
  );
}

export default function OrderLineTailoring({ t, item }: OrderLineTailoringProps) {
  const photos = additionsImages(item);
  return (
    <div className="grid grid-cols-1 gap-2 text-sm text-content-muted font-bold relative z-10">
      <div className="flex items-center gap-2">
        <div className="w-1.5 h-1.5 rounded-full bg-brand/30" />
        <span>{t('orders.fabric')}: <span className="text-content">{item.fabric === 'custom' ? t('orders.external_fabric') : (item.fabric || t('orders.not_specified'))}</span></span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-1.5 h-1.5 rounded-full bg-brand/30" />
        <span>{t('orders.additions')}: <span className="text-content">{item.additions || t('orders.none')}</span></span>
      </div>
      {photos.length > 0 && <AdditionsThumbs paths={photos} label={t('orders.fit.additions_photos')} />}
      <div className="flex items-center gap-2 text-brand">
        <Icon name="seen-embroidery" size={14} />
        <span>{t('orders.embroidery')}: <span className="font-black">{item.embroidery || t('orders.none')}</span></span>
      </div>
      {/* The line's tailoring options (seen-measurement-templates-task.md, phase 5). */}
      <StyleChoices values={item} />
    </div>
  );
}
