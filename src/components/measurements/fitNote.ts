/** Moved as it was from ThobeMeasurementSelector.tsx (seen-measure-guard-task.md), to make room for the guard. */
// A note grows to its text, up to two lines.
export const fitNote = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = 'auto';
  if (el.scrollHeight > 0) el.style.height = `${Math.min(el.scrollHeight, 64)}px`;
};
