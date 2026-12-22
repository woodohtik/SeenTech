import { useRef, useState } from 'react';

/**
 * Photos uploading in more than one place of the order (seen-order-inline-customer-task.md, item 3): the order's own
 * and a piece's «إضافات أخرى». Each place reports through its own `report(key)` (the same function every time);
 * `busy` while any one is still uploading.
 */
export function useUploadsBusy() {
  const [state, setState] = useState<Record<string, boolean>>({});
  const reporters = useRef<Record<string, (busy: boolean) => void>>({});
  const report = (key: string) => (reporters.current[key] ??= (busy: boolean) => setState((now) => (!!now[key] === busy ? now : { ...now, [key]: busy })));
  return { busy: Object.values(state).some(Boolean), report };
}
