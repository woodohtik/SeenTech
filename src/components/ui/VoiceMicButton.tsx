import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Mic } from 'lucide-react';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition';
import { useToast } from '../../contexts/ToastContext';
import { cn } from '../../lib/utils';

export interface VoiceMicButtonProps {
  onResult: (transcript: string) => void;
  ariaLabel?: string; // defaults to a translated, sensible label if omitted
  /** Extra classes for the button, e.g. a larger touch target. */
  className?: string;
  /** Icon size in px (default 18). */
  iconSize?: number;
  /**
   * Inside a field's end box (IconInput sets it): the button is the box -- its whole width and height, the icon
   * in the middle, no padding drawn out past the field's frame (seen-home-order-login-polish-task.md, phase 3).
   */
  inField?: boolean;
}

export function VoiceMicButton({ onResult, ariaLabel, className, iconSize = 18, inField = false }: VoiceMicButtonProps) {
  const { t } = useTranslation();
  const { error: toastError } = useToast();
  const { isSupported, isListening, transcript, error, start, stop } = useSpeechRecognition();

  useEffect(() => {
    if (transcript) onResult(transcript);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transcript]);

  // Permission/network failures otherwise fail silently here -- the button
  // just stops pulsing with no further feedback. Surface the same messages
  // the voice measurement wizard shows for the same error codes.
  useEffect(() => {
    if (error === 'not-allowed') {
      toastError(
        t(
          'measurements.voice_wizard_not_allowed',
          'يحتاج الوصول للمايكروفون. فعّله من إعدادات المتصفح.'
        )
      );
    } else if (error === 'network') {
      toastError(t('measurements.voice_wizard_network_error', 'تحقّق من الاتصال بالإنترنت'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  if (!isSupported) return null;

  return (
    <button
      type="button"
      onClick={isListening ? stop : start}
      aria-label={ariaLabel ?? t('common.voice_input', 'إدخال صوتي')}
      // In a field the box is the press area (44px wide, the field's height): it keeps the size it is drawn at on a touch screen too.
      data-in-field={inField ? '' : undefined}
      data-touch-ok={inField ? '' : undefined}
      className={cn('cursor-pointer transition-colors', inField ? 'grid size-full place-items-center hover:bg-brand/5 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand' : 'p-[13px] -m-[13px] rounded-full', className, isListening && 'text-brand animate-pulse')}
    >
      <Mic size={iconSize} aria-hidden="true" className="shrink-0" />
    </button>
  );
}

/** IconInput reads this: as a field's end icon the button fills the end box instead of sitting in its padding. */
VoiceMicButton.fillsField = true;
