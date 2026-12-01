export interface ThobeMeasurements {
  collar: number;
  chest: number;
  shoulders: number;
  sleeves: number;
  length: number;
  bottomWidth: number;
}
export interface Measurements {
  length?: number;
  shoulder?: number;
  chest?: number;
  waist?: number;
  hips?: number;
  sleeve?: number;
  neck?: number;
  bottomWidth?: number;
  handWidth?: number;
  midSleeveWidth?: number;
  cuffLength?: number;
  // Added with the approved fifteen-measurement list (constants/measurementFields.ts)
  sleeveCuff?: number;
  sleeveTopWidth?: number;
  sleeveHem?: number;
  cuffWidth?: number;
  bottomHem?: number;
  neckFold?: number;
  /** A note per measurement, staff only (constants/measurementFields.ts FieldNotes). */
  fieldNotes?: Partial<Record<string, string>>;
  /** A shop template's library and own measurements, in cm by key (constants/measurementTemplate.ts). */
  custom?: Record<string, number>;
  // Visual/Sector specific fields
  collarType?: string; // الياقة
  cuffType?: string;   // الكبك
  pocketType?: string; // الجيب
  chestStyle?: string; // الصدر
  shoulderStyle?: string; // الكتف
  cuttingType?: string; // نوع التفصيل (قصّة إقليمية)
  collarPadding?: 'hard' | 'soft'; // الحشوة
  thobeMeasurements?: ThobeMeasurements;
  // New fields for customization
  closureType?: 'zipper' | 'buttons' | 'snaps';
  /** seen-measurement-templates-task.md, phase 5: the new style groups (an option id or the shop's c_ one). */
  collarTip?: string;
  pocketShape?: string;
  cuffStyle?: string;
  jabzorShape?: string; // سحاب/أزرار
  closureVisibility?: 'hidden' | 'visible'; // مخفي/ظاهر
}
