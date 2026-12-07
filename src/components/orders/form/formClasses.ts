const inputClass =
  "w-full bg-surface border border-border rounded-xl p-3 text-sm font-semibold text-content outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand";
const smallLabelClass = "text-sm text-content-muted font-bold uppercase";
// 16px, no uppercase (DESIGN.md §2, §7); one line high, so a row's fields line up.
const sectionLabelClass = "text-base font-bold text-content leading-6";

// A field's name in the new order's top strip and its rows: one short line (14px), so the page keeps its height.
const stripLabelClass = "block truncate text-sm font-bold leading-5 text-content-muted";

export { inputClass, smallLabelClass, sectionLabelClass, stripLabelClass };
