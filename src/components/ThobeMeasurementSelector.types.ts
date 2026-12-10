/** The props of ThobeMeasurementSelector.tsx (moved from it as they were: seen-measure-guard-task.md, before its own changes). */
import type { Measurements } from '../types';
import type { FigureStyleZones } from './measurements/ThobeStyleZones';
import type { MeasurementUnit } from '../utils/measurementUnits';
import type { FabricEstimateSettings } from '../utils/fabricEstimate';
import type { TemplateField } from '../constants/measurementTemplate';

export interface ThobeMeasurementSelectorProps {
  values: Measurements;
  /** The thobe's parts to press, drawn as chosen (seen-thobe-tap-style-prefs-task.md, phase 3): the areas; the marks are the card's part buttons here. */
  styleZones?: FigureStyleZones;
  onChange: (values: Measurements) => void;
  readOnly?: boolean;
  measurementUnit: MeasurementUnit;
  /**
   * Staff screens only: shows how much fabric the thobe takes under the
   * figure, recomputed on every change. Leave it out on the customer form.
   */
  fabricEstimate?: { settings: FabricEstimateSettings; fabricWidthCm?: number | null };
  /**
   * A note field beside each measurement (staff only). Off on the customer's
   * own link: it neither shows nor sends the tailor's notes.
   */
  showNotes?: boolean;
  /**
   * The shop's measurement template (seen-measurement-templates-task.md):
   * its order, numbers, columns and its own measurements. Left out: today's
   * list, exactly.
   */
  template?: readonly TemplateField[];
  /** The required measurements left empty after a save was refused (a piece's page): each one's field is marked. Left out: nothing is marked. */
  invalid?: ReadonlySet<string>;
  /**
   * The drawing stays in view while the fields scroll by, no taller than the box that scrolls them (--figure-room, set by that box;
   * a piece's page, which is the window's height). Left out: the drawing is as it was.
   */
  stickyFigure?: boolean;
}
