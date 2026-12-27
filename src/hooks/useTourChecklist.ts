import { useMemo } from 'react';
import { tourChecklist, type TourChecklistItem } from '../config/tourSteps';
import { isPosOn } from '../components/sales/salesSections';
import { sellsReadyMadeOnly } from '../services/verticalService';
import { useVerticalConfig } from './useVerticalConfig';

/**
 * The shop's «خطوات البدء السريع», for whoever may do each: without the selling screen no «أول عملية بيع»; a
 * ready-made shop's first product, then its first sale (seen-ready-made-vertical-task.md, question 5). The tour's
 * finish and the bar on every page read the same list.
 */
export function useTourChecklist(can: (permission: string) => boolean): TourChecklistItem[] {
  const { modules, capabilities } = useVerticalConfig();
  const posOn = isPosOn(modules);
  const readyMade = sellsReadyMadeOnly(capabilities);
  return useMemo(
    () => tourChecklist(posOn, readyMade).filter((item) => !item.permission || can(item.permission)),
    [can, posOn, readyMade],
  );
}
