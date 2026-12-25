import { useTranslation } from 'react-i18next';
import { SalemAvatar } from '../assistant/chat/SalemAvatar';
import { useAssistantControl } from '../assistant/AssistantControlContext';
import { usePosCartOnScreen } from '../../lib/posCartOnScreen';

/**
 * «المساعد» at the end of «المبيعات»' tab bar -- the left, in Arabic, the same
 * side as on every page -- while the cashier's cart is on screen and the
 * floating button is hidden so it does not cover the totals or «الدفع»
 * (seen-assistant-button-sales-side-task.md). It opens the same panel. Q1:
 * the assistant's mark in the brand colour, 40px high, its word from
 * 1024px of content (main-1024: 1280px of window with the sidebar open).
 */
export default function SalesAssistantButton() {
  const { t } = useTranslation();
  const { open, setOpen, available } = useAssistantControl();
  const cartOnScreen = usePosCartOnScreen();
  if (!cartOnScreen || !available) return null;
  return (
    <div className="shrink-0 px-4 main-640:px-6 py-1.5">
      <button
        type="button"
        data-sales-assistant=""
        onClick={() => setOpen(true)}
        aria-label={t('ai.short_name')}
        aria-expanded={open}
        aria-controls="seen-assistant-panel"
        aria-haspopup="dialog"
        title={t('ai.launcher')}
        // Salem's own button (seen-assistant-salem-chat-task.md, item 13): his picture, his name from 1024px.
        className="h-10 min-w-10 inline-flex items-center justify-center gap-2 !rounded-full bg-[#0B5A7A] ps-1 pe-1 main-1024:pe-3.5 text-sm font-semibold text-white shadow-sm hover:brightness-110 cursor-pointer"
      >
        <SalemAvatar size={32} ring />
        <span aria-hidden="true" className="hidden main-1024:inline">{t('ai.short_name')}</span>
      </button>
    </div>
  );
}
