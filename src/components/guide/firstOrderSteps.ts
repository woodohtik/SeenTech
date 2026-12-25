/** The order's tabs under 900px that hold a step (the order page's own OrderTab has these, and «التفضيلات»). */
export type GuideTab = 'pieces' | 'measures' | 'pay';

/**
 * The first order guide's steps (seen-first-order-guide-task.md, question 4). Each points at one place on the
 * page and is passed when the person has really done it, read from the order's form (GuideForm), not by a
 * «التالي». Only the optional ones -- the measurements when the shop requires none, and the payment -- have
 * «التالي». Pure: the component (FirstOrderGuide) draws them.
 */

/** What the order's form tells the guide (useFirstOrderGuideForm). */
export interface GuideForm {
  /** A customer chosen. */
  customer: boolean;
  /** The first piece's type, and its fabric (the customer's own counts; a service line has none to choose). */
  garment: boolean;
  fabric: boolean;
  /** The page shows measurements (the activity has them). */
  measures: boolean;
  /** At least one measurement written (a returning customer's saved ones count). */
  measured: boolean;
  /** The shop marked measurements required, and how many of those are still empty. */
  measuresRequired: boolean;
  measuresMissing: number;
  /** The first piece's price above 0. */
  price: boolean;
  /** The delivery date chosen. */
  date: boolean;
  /** The order is saved. */
  saved: boolean;
}

export type GuideStepKey = 'new_order' | 'customer' | 'piece' | 'measure' | 'price' | 'when' | 'money' | 'save';

export interface GuideStep {
  key: GuideStepKey;
  /** The place the frame goes around (the first one drawn on screen). */
  target: string;
  /** Under 900px the order is tabs: the one holding the step's place. */
  tab?: GuideTab;
}

export const FIRST_ORDER_STEPS: readonly GuideStep[] = [
  { key: 'new_order', target: '[data-tool="new_order"]' },
  { key: 'customer', target: '[data-order-customer]' },
  { key: 'piece', target: '[data-order-piece-card="0"]', tab: 'pieces' },
  { key: 'measure', target: '[data-order-measure]', tab: 'measures' },
  { key: 'price', target: '[data-order-piece-card="0"] [data-order-price]', tab: 'pieces' },
  { key: 'when', target: '[data-order-date]', tab: 'pay' },
  { key: 'money', target: '[data-order-money]', tab: 'pay' },
  { key: 'save', target: '[data-order-save]' },
];

const indexOf = (key: GuideStepKey) => FIRST_ORDER_STEPS.findIndex((s) => s.key === key);

/** «التالي» shows on this step: the payment always; the measurements when none is required. */
export function isOptional(key: GuideStepKey, form: GuideForm): boolean {
  return key === 'money' || (key === 'measure' && !form.measuresRequired);
}

/** Done, from the form; `passed` = the person went beyond it with «التالي» (an optional step). */
function isDone(key: GuideStepKey, form: GuideForm, passed: boolean): boolean {
  switch (key) {
    case 'new_order': return true; // on the order's page
    case 'customer': return form.customer;
    case 'piece': return form.garment && form.fabric;
    case 'measure': return form.measuresRequired ? form.measured && form.measuresMissing === 0 : form.measured || passed;
    case 'price': return form.price;
    case 'when': return form.date;
    case 'money': return passed;
    case 'save': return form.saved;
  }
}

/**
 * The step to show on the order's page: the first one not done (a step done before is passed by itself, and a
 * field emptied brings its step back). `reached` = the furthest step shown so far: an optional step before it
 * was passed with «التالي». -1 once the order is saved.
 */
export function currentStep(form: GuideForm, reached: number): number {
  if (form.saved) return -1;
  for (let i = 1; i < FIRST_ORDER_STEPS.length; i++) {
    const { key } = FIRST_ORDER_STEPS[i];
    if (key === 'measure' && !form.measures) continue;
    if (!isDone(key, form, isOptional(key, form) && i < reached)) return i;
  }
  return indexOf('save');
}

/** «الخطوة n من total»: a shop without measurements has seven. */
export function stepNumber(key: GuideStepKey, measures: boolean): { n: number; total: number } {
  const steps = FIRST_ORDER_STEPS.filter((s) => measures || s.key !== 'measure');
  return { n: steps.findIndex((s) => s.key === key) + 1, total: steps.length };
}
