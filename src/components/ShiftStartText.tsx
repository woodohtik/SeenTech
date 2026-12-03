import { useTranslation } from 'react-i18next';
import { localDateISO } from '../utils/localDate';
import { dateText, timeText } from '../lib/dateText';

/**
 * When the open shift started, in the shift bar (seen-live-audit-round4-2026-12-03-task.md, M7).
 * Today's shift shows its time; a shift left open from an earlier day shows
 * its date too, and says so -- «01:29 ص» alone read like this morning.
 */
export function ShiftStartText({ start, now = new Date() }: { start: string; now?: Date }) {
  const { t, i18n } = useTranslation();
  const earlierDay = localDateISO(new Date(start)) < localDateISO(now);
  return (
    <>
      <span className="font-bold text-content">
        {earlierDay && <>{dateText(start)} </>}{timeText(start, i18n.language)}
      </span>
      {earlierDay && (
        <span className="ms-2 inline-block px-2 py-0.5 rounded-lg bg-warning/10 text-warning text-sm font-black" role="status">
          {t('sales.shift_open_since_earlier_day')}
        </span>
      )}
    </>
  );
}
