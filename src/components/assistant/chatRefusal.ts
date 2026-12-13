import type { ChatNotice } from './types';
import { ownMessageOr } from '../../lib/userFacingError';

// What /api/chat's refusals mean (403 / 429 / 503), moved out of
// useAssistantChat.ts unchanged (seen-assistant-speed-task.md, phase 2, to keep
// that file under its size cap). Null when the response is not one of them.
export async function refusalNotice(res: Response, t: (key: string) => string): Promise<ChatNotice | null> {
  const kinds: Record<number, [ChatNotice['kind'], string]> = {
    // Stays on screen until the user closes the panel: it used to close
    // itself after 2.5s, before the reason could be read.
    403: ['disabled', 'ai.assistant_disabled_message'],
    429: ['limit', 'ai.daily_limit_reached'],
    503: ['not_configured', 'ai.not_configured_message'],
  };
  const kind = kinds[res.status];
  if (!kind) return null;
  const data = await res.json().catch(() => ({}));
  return { kind: kind[0], message: ownMessageOr(data.message, t(kind[1]), { silent: true }), canRetry: false };
}
