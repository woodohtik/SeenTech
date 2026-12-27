/**
 * The names of the icons in design-system/icons/ (seen-own-icons-task.md, plan step 1): a name that is not
 * here stops the build. seenIconNames.test.ts holds this list to the folder, both ways.
 */
export const SEEN_ICON_NAMES = [
  'alarm', 'alert-triangle', 'armchair', 'arrow-back-up', 'building-bank', 'calculator', 'calendar-check',
  'calendar-event', 'calendar-time', 'cash-banknote', 'chart-bar', 'chart-line', 'chart-pie', 'circle-check',
  'circle-x', 'clipboard-check', 'clipboard-list', 'clipboard-plus', 'clock', 'clothes-rack', 'coins', 'credit-card',
  'discount', 'file-invoice', 'flag', 'hanger', 'hourglass', 'ironing-1', 'list-check', 'needle', 'needle-thread',
  'nfc', 'package', 'percentage', 'printer', 'progress-check', 'qrcode', 'receipt', 'receipt-refund', 'refresh',
  'report-money', 'ruler-2', 'ruler-measure', 'scissors', 'seen-abaya', 'seen-bisht', 'seen-button', 'seen-chalk',
  'seen-collar', 'seen-curtain', 'seen-curtain-rail', 'seen-cushion', 'seen-dress', 'seen-embroidery',
  'seen-fabric-bolt', 'seen-fitting', 'seen-foam', 'seen-garment-bag', 'seen-measure-body', 'seen-measure-book',
  'seen-order-tag', 'seen-pattern', 'seen-pin-cushion', 'seen-register', 'seen-riyal', 'seen-sewing-machine',
  'seen-sofa', 'seen-staple-gun', 'seen-swatch-book', 'seen-tailor', 'seen-tape-measure', 'seen-thimble',
  'seen-thobe', 'seen-window-measure', 'shopping-bag-check', 'trending-down', 'trending-up', 'truck-delivery',
  'wallet', 'wash',
] as const;

export type SeenIconName = (typeof SEEN_ICON_NAMES)[number];
