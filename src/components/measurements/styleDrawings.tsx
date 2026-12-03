/**
 * A drawing for every built-in tailoring option (seen-measurement-templates-task.md,
 * phase 5), redrawn in seen-style-drawings-redesign-task.md: 64x64, each part
 * shown where it sits on the thobe, light fabric fill, a darker fill for the
 * part the option is about, dashed stitching and clear buttons -- all in the
 * current colour (the selected button's white, the print's black, the theme).
 * A shop's own option shows its picture; without one, nothing (it shows by name).
 * Copied as-is from docs/tasks/reference/seen-style-drawings.reference.tsx.txt.
 */
import React from 'react';
import type { StyleOption } from '../../constants/styleOptions';

type Art = React.ReactNode;

// الخط الأساسي (محيط القطعة).
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const F = { fill: 'currentColor', fillOpacity: 0.12 };                       // قماش
const F2 = { fill: 'currentColor', fillOpacity: 0.26 };                      // الجزء المقصود (أغمق)
const D = { strokeWidth: 1.4 };                                              // تفصيلة
const ST = { strokeWidth: 1.2, strokeDasharray: '2.2 2.6', opacity: 0.7 };   // خياطة
const G = { strokeWidth: 1.6, opacity: 0.38 };                               // سياق باهت
const B = { strokeWidth: 1.4, fill: 'currentColor', fillOpacity: 0.28 };     // زر
const K = { fill: 'currentColor', stroke: 'none' };                          // نقطة مصمتة

const DRAWINGS: Record<string, Record<string, Art>> = {
  // نوع الياقة
  collarType: {
    classic: <><path {...G} d="M10.5 40C7 42 3.5 46 1.5 52M53.5 40c3.5 2 7 6 9 12"/><path {...F} d="M12 20C15 6 49 6 52 20C47 27 39 31 33 33H31C25 31 17 27 12 20Z"/><path {...F2} d="M12 20C17 27 25 31 31 33L19 52 4 30Z"/><path {...F2} d="M52 20C47 27 39 31 33 33L45 52 60 30Z"/><path {...ST} d="M27.5 35.5 19.3 47.8 8 31.5"/><path {...ST} d="M36.5 35.5 44.7 47.8 56 31.5"/><path {...D} d="M27 40.5V62M37 40.5V62"/><circle {...B} cx="32" cy="48" r="3.4"/><circle {...K} cx="32" cy="48" r="1.1"/></>, // كلاسيك
    mandarin: <><path {...G} d="M8 39C4.5 42 2.5 46 1.5 51M56 39c3.5 3 5.5 7 6.5 12"/><path {...F} d="M11 24C14 11 50 11 53 24C46 33 18 33 11 24Z"/><path {...F2} d="M11 24C18 33 46 33 53 24L56 39C48 49 16 49 8 39Z"/><path {...ST} d="M11.5 36.5C19 45.5 45 45.5 52.5 36.5"/><path {...D} d="M37 30.5V46.2"/><circle {...B} cx="30.5" cy="38.5" r="3.4"/><circle {...K} cx="30.5" cy="38.5" r="1.1"/><path {...D} d="M26.5 46.2V62M37 46.2V62"/></>, // صيني
    mandarin2: <><path {...G} d="M8 41C4.5 44 2.5 48 1.5 53M56 41c3.5 3 5.5 7 6.5 12"/><path {...F} d="M11 15C14 2 50 2 53 15C46 24 18 24 11 15Z"/><path {...F2} d="M11 15C18 24 46 24 53 15L56 41C48 51 16 51 8 41Z"/><path {...ST} d="M11.5 38.5C19 47.5 45 47.5 52.5 38.5"/><path {...D} d="M37 21.5V48.2"/><circle {...B} cx="30.5" cy="32" r="3.4"/><circle {...K} cx="30.5" cy="32" r="1.1"/><circle {...B} cx="30.5" cy="43" r="3.4"/><circle {...K} cx="30.5" cy="43" r="1.1"/><path {...D} d="M26.5 48.2V62M37 48.2V62"/></>, // صيني حبتين
  },
  // طرف الرقبة
  collarTip: {
    square: <><path {...G} d="M30 47V61M34 47V61"/><path {...F} d="M5 23L30 27V47L5 43Z"/><path {...F} d="M59 23L34 27V47L59 43Z"/><path {...D} d="M21 37.5h5"/><circle {...B} cx="41" cy="37.5" r="2.4"/></>, // مربع
    round: <><path {...G} d="M30 47V61M34 47V61"/><path {...F} d="M5 23L22 25.7Q30 27 30 35V47L5 43Z"/><path {...F} d="M59 23L42 25.7Q34 27 34 35V47L59 43Z"/><path {...D} d="M21 37.5h5"/><circle {...B} cx="41" cy="37.5" r="2.4"/></>, // مدوّر
    angled: <><path {...G} d="M30 47V61M34 47V61"/><path {...F} d="M5 23L21 25.5 30 35V47L5 43Z"/><path {...F} d="M59 23L43 25.5 34 35V47L59 43Z"/><path {...D} d="M21 37.5h5"/><circle {...B} cx="41" cy="37.5" r="2.4"/></>, // مائل
  },
  // نوع الحشو (الياقة)
  collarPadding: {
    hard: <><path {...G} d="M8 40C4.5 43 2.5 47 1.5 52M56 40c3.5 3 5.5 7 6.5 12"/><path {...F} d="M11 19C14 6 50 6 53 19C46 28 18 28 11 19Z"/><path {...F2} d="M11 19C18 28 46 28 53 19L56 40C48 50 16 50 8 40Z"/><path {...D} d="M15 23.5V41.5M20.5 25.9V43.6M26 27.4V44.8M31.5 27.9V45.3M42.5 26.3V43.9M48 24V42"/><path {...D} d="M37 25.5V47.2"/><path {...D} d="M26.5 47.2V62M37 47.2V62"/></>, // قاسي
    soft: <><path {...G} d="M8 40C4.5 43 2.5 47 1.5 52M56 40c3.5 3 5.5 7 6.5 12"/><path {...F} d="M11 19C14 6 50 6 53 19C46 28 18 28 11 19Z"/><path {...F} d="M11 19C18 28 46 28 53 19L56 40C48 50 16 50 8 40Z"/><path {...D} d="M13 28.4L14.9 30.6L16.8 31.7L18.7 31.5L20.6 30.8L22.5 30.8L24.4 31.9L26.3 33.6L28.2 34.8L30.1 34.7L32 33.6L33.9 32.3L35.8 31.9L37.7 32.6L39.6 33.6L41.5 33.8L43.4 32.6L45.3 30.6L47.2 28.8L49.1 28.1L51 28.4"/><path {...D} d="M13 36L14.9 38.2L16.8 39.2L18.7 39L20.6 38.3L22.5 38.2L24.4 39.3L26.3 41L28.2 42.2L30.1 42.1L32 41L33.9 39.7L35.8 39.4L37.7 40.1L39.6 41.1L41.5 41.2L43.4 40.1L45.3 38.1L47.2 36.4L49.1 35.8L51 36"/><path {...D} d="M37 25.5V47.2"/><path {...D} d="M26.5 47.2V62M37 47.2V62"/></>, // لين
  },
  // شكل الجيب
  pocketShape: {
    pointed: <><path {...F} d="M18 12h28v28L32 53 18 40Z"/><path {...D} d="M18 18.5h28"/><path {...ST} d="M21.5 22v16.5L32 48.5l10.5-10V22"/></>, // مدبب
    square: <><path {...F} d="M18 12h28v39H18Z"/><path {...D} d="M18 18.5h28"/><path {...ST} d="M21.5 22v25.5h21V22"/></>, // مربع
    round: <><path {...F} d="M18 12h28v27c0 8-5 12-14 12s-14-4-14-12Z"/><path {...D} d="M18 18.5h28"/><path {...ST} d="M21.5 22v17c0 6 3.5 8.5 10.5 8.5s10.5-2.5 10.5-8.5V22"/></>, // مدوّر
    flap: <><path {...F} d="M18 14h28v37H18Z"/><path {...ST} d="M21.5 32v15.5h21V32"/><path {...F2} d="M16 12h32v10L32 30 16 22Z"/><circle {...B} cx="32" cy="22.5" r="2.3"/></>, // بغطاء
  },
  // نوع الجيب
  pocketType: {
    hidden: <><path {...G} d="M8 8h48v48H8z"/><path {...ST} d="M21 26v17c0 5 4 7 11 7s11-2 11-7V26"/><path d="M19 26h26" strokeWidth={3}/><path {...D} d="M19 22.5v7M45 22.5v7"/></>, // مخفي
    visible: <><path {...G} d="M8 8h48v48H8z"/><path {...F2} d="M20 20h24v20L32 50 20 40Z"/><path {...D} d="M20 25.5h24"/></>, // ظاهر
    none: <><path {...G} d="M8 8h48v48H8z"/><path {...ST} d="M20 20h24v20L32 50 20 40Z"/><path d="M15 53 49 15" strokeWidth={2.4}/></>, // بدون جيب
  },
  // الكبك
  cuffStyle: {
    plain: <><path {...F} d="M19 4 22 57.5a1.5 1.5 0 0 0 1.5 1.5h17a1.5 1.5 0 0 0 1.5-1.5L45 4"/><path {...ST} d="M22 50.5h20"/></>, // سادة بدون كبك
    button: <><path {...F} d="M19 4 22.5 39h19L45 4"/><path {...F2} d="M20.5 39h23v18.5a1.5 1.5 0 0 1-1.5 1.5h-20a1.5 1.5 0 0 1-1.5-1.5Z"/><path {...D} d="M38 39V27"/><circle {...B} cx="38" cy="48.5" r="2.8"/><path {...ST} d="M23.5 42.5h17M23.5 55h17"/></>, // كبك زر
    cufflink: <><path {...F} d="M19 4 22.5 39h19L45 4"/><path {...F2} d="M20.5 39h23v18.5a1.5 1.5 0 0 1-1.5 1.5h-20a1.5 1.5 0 0 1-1.5-1.5Z"/><path {...D} d="M38 39V27"/><path {...D} d="M20.5 46h23"/><circle {...B} cx="35" cy="52" r="2.6"/><circle {...B} cx="42" cy="52" r="2.6"/><path d="M37.6 52h1.8" strokeWidth={2.6}/></>, // كبك أزرار (كفلنك)
  },
  // نوع الكبك
  cuffType: {
    square: <><path {...F} d="M17 4 14 28H50L47 4"/><path {...D} d="M23 12V28"/><path {...F2} d="M10 28H54V56H10Z"/><path {...ST} d="M14 32h36"/><circle {...B} cx="21" cy="40" r="3"/></>, // مربع
    round: <><path {...F} d="M17 4 14 28H50L47 4"/><path {...D} d="M23 12V28"/><path {...F2} d="M10 28H54V56H23Q10 56 10 43Z"/><path {...ST} d="M14 32h36"/><circle {...B} cx="21" cy="40" r="3"/></>, // دائري
    angled: <><path {...F} d="M17 4 14 28H50L47 4"/><path {...D} d="M23 12V28"/><path {...F2} d="M10 28H54V56H22L10 44Z"/><path {...ST} d="M14 32h36"/><circle {...B} cx="21" cy="40" r="3"/></>, // مائل
  },
  // شكل الجبزور
  jabzorShape: {
    pointed: <><path {...F} d="M24 4V47L32 58 40 47V4"/><path {...ST} d="M27.5 6V45.5L32 52.5 36.5 45.5V6"/><path {...D} d="M24 43.5h16"/><circle {...B} cx="32" cy="13" r="2.6"/><circle {...B} cx="32" cy="24" r="2.6"/><circle {...B} cx="32" cy="35" r="2.6"/></>, // مدبب
    square: <><path {...F} d="M24 4V56H40V4"/><path {...ST} d="M27.5 6V52.5H36.5V6"/><path {...D} d="M24 43.5h16"/><circle {...B} cx="32" cy="13" r="2.6"/><circle {...B} cx="32" cy="24" r="2.6"/><circle {...B} cx="32" cy="35" r="2.6"/></>, // مربع
    round: <><path {...F} d="M24 4V48Q24 57 32 57Q40 57 40 48V4"/><path {...ST} d="M27.5 6V47.5Q27.5 53.5 32 53.5Q36.5 53.5 36.5 47.5V6"/><path {...D} d="M24 43.5h16"/><circle {...B} cx="32" cy="13" r="2.6"/><circle {...B} cx="32" cy="24" r="2.6"/><circle {...B} cx="32" cy="35" r="2.6"/></>, // مدوّر
  },
  // نوع الإغلاق
  closureType: {
    buttons: <><path {...F} d="M20 4h24v56H20z"/><circle {...B} cx="32" cy="14" r="5.2"/><circle {...K} cx="30.3" cy="14" r="1"/><circle {...K} cx="33.7" cy="14" r="1"/><circle {...B} cx="32" cy="32" r="5.2"/><circle {...K} cx="30.3" cy="32" r="1"/><circle {...K} cx="33.7" cy="32" r="1"/><circle {...B} cx="32" cy="50" r="5.2"/><circle {...K} cx="30.3" cy="50" r="1"/><circle {...K} cx="33.7" cy="50" r="1"/></>, // أزرار
    zipper: <><path {...F} d="M20 4h24v56H20z"/><path {...D} d="M32 5V59"/><path {...D} d="M27 27h5"/><path {...D} d="M32 30h5"/><path {...D} d="M27 33h5"/><path {...D} d="M32 36h5"/><path {...D} d="M27 39h5"/><path {...D} d="M32 42h5"/><path {...D} d="M27 45h5"/><path {...D} d="M32 48h5"/><path {...D} d="M27 51h5"/><path {...D} d="M32 54h5"/><path {...D} d="M27 57h5"/><path {...F2} d="M27 8h10v9l-5 4-5-4Z"/><path {...D} d="M32 21v5"/><circle {...D} cx="32" cy="14" r="1.6"/></>, // سحاب
    snaps: <><path {...F} d="M20 4h24v56H20z"/><circle {...B} cx="32" cy="14" r="5.6"/><circle {...D} cx="32" cy="14" r="2.6"/><circle {...K} cx="32" cy="14" r=".900"/><circle {...B} cx="32" cy="32" r="5.6"/><circle {...D} cx="32" cy="32" r="2.6"/><circle {...K} cx="32" cy="32" r=".900"/><circle {...B} cx="32" cy="50" r="5.6"/><circle {...D} cx="32" cy="50" r="2.6"/><circle {...K} cx="32" cy="50" r=".900"/></>, // طقطق
  },
  // ظهور الإغلاق
  closureVisibility: {
    visible: <><path {...F} d="M20 4h24v56H20z"/><circle {...B} cx="32" cy="14" r="5.2"/><circle {...K} cx="30.3" cy="14" r="1"/><circle {...K} cx="33.7" cy="14" r="1"/><circle {...B} cx="32" cy="32" r="5.2"/><circle {...K} cx="30.3" cy="32" r="1"/><circle {...K} cx="33.7" cy="32" r="1"/><circle {...B} cx="32" cy="50" r="5.2"/><circle {...K} cx="30.3" cy="50" r="1"/><circle {...K} cx="33.7" cy="50" r="1"/></>, // ظاهر
    hidden: <><path {...F} d="M20 4h24v56H20z"/><path {...F2} d="M20 4h17v56H20z"/><path {...ST} d="M34 6v52"/><circle {...ST} cx="32" cy="14" r="5.2"/><circle {...ST} cx="32" cy="32" r="5.2"/><circle {...ST} cx="32" cy="50" r="5.2"/></>, // مخفي
  },
  // تصميم الصدر
  chestStyle: {
    plain: <><path {...F} d="M8 13 24 8c2 5 5 7 8 7s6-2 8-7l16 5v46H8Z"/><path {...D} d="M28.5 15V59M35.5 15V59"/><circle {...B} cx="32" cy="25" r="2"/><circle {...B} cx="32" cy="38" r="2"/><circle {...B} cx="32" cy="51" r="2"/></>, // سادة
    pleated: <><path {...F} d="M8 13 24 8c2 5 5 7 8 7s6-2 8-7l16 5v46H8Z"/><path {...D} d="M28.5 15V59M35.5 15V59"/><circle {...B} cx="32" cy="25" r="2"/><circle {...B} cx="32" cy="38" r="2"/><circle {...B} cx="32" cy="51" r="2"/><path {...D} d="M13 17V59"/><path {...D} d="M18.5 17V59"/><path {...D} d="M24 17V59"/><path {...D} d="M40 17V59"/><path {...D} d="M45.5 17V59"/><path {...D} d="M51 17V59"/><path {...ST} d="M15.2 17V59"/><path {...ST} d="M20.7 17V59"/><path {...ST} d="M42.2 17V59"/><path {...ST} d="M47.7 17V59"/></>, // كسرات
  },
  // تصميم الكتف
  shoulderStyle: {
    plain: <><path {...F} d="M5 58 10 27 25 17c2 4 4.5 5.5 7 5.5s5-1.5 7-5.5L54 27l5 31"/><path {...G} d="M10 27c3 9 4 20 4 31M54 27c-3 9-4 20-4 31"/></>, // سادة
    padded: <><path {...F} d="M5 58 10 27 25 17c2 4 4.5 5.5 7 5.5s5-1.5 7-5.5L54 27l5 31"/><path {...G} d="M10 27c3 9 4 20 4 31M54 27c-3 9-4 20-4 31"/><path {...F2} d="M10 27 23 18.5c-1 5-5 10-12.3 13Z"/><path {...F2} d="M54 27 41 18.5c1 5 5 10 12.3 13Z"/></>, // حشوة
    double: <><path {...F} d="M5 58 10 27 25 17c2 4 4.5 5.5 7 5.5s5-1.5 7-5.5L54 27l5 31"/><path {...G} d="M10 27c3 9 4 20 4 31M54 27c-3 9-4 20-4 31"/><path {...D} d="M8.5 36c8-3 14-5 23.5-5s15.5 2 23.5 5"/><path {...ST} d="M8 39.5c8-3 14.5-5 24-5s16 2 24 5"/></>, // دبل
  },
  // نوع التفصيل
  cuttingType: {
    saudi: <><path {...F} d="M23 15 7 22l4 39h42l4-39-16-7"/><path {...G} d="M13 26c2 10 3 22 3 35M51 26c-2 10-3 22-3 35"/><path {...F2} d="M23 15V7c3 1.8 6 2.7 9 2.7s6-.900 9-2.7V15c-2 2.2-5 3.3-9 3.3s-7-1.1-9-3.3Z"/><path {...D} d="M32 9.7V18.3"/><circle {...K} cx="32" cy="10.5" r="1.1"/><circle {...K} cx="32" cy="14.2" r="1.1"/><path {...D} d="M29 18.3V40l3 4 3-4V18.3"/><circle {...K} cx="32" cy="24" r="1.3"/><circle {...K} cx="32" cy="30" r="1.3"/><circle {...K} cx="32" cy="36" r="1.3"/></>, // سعودي
    kuwaiti: <><path {...F} d="M23 15 7 22l4 39h42l4-39-16-7"/><path {...G} d="M13 26c2 10 3 22 3 35M51 26c-2 10-3 22-3 35"/><path {...F2} d="M23 15V10c3 1.8 6 2.7 9 2.7s6-.900 9-2.7V15c-2 2.2-5 3.3-9 3.3s-7-1.1-9-3.3Z"/><path {...D} d="M32 12.7V18.3"/><circle {...K} cx="32" cy="13.6" r="1.1"/><path {...D} d="M29 18.3V34l3 4 3-4V18.3"/><circle {...K} cx="32" cy="24" r="1.3"/><circle {...K} cx="32" cy="30" r="1.3"/></>, // كويتي
    qatari: <><path {...F} d="M23 15 7 22l4 39h42l4-39-16-7"/><path {...G} d="M13 26c2 10 3 22 3 35M51 26c-2 10-3 22-3 35"/><path {...F} d="M23 13C25 7.5 39 7.5 41 13C38.5 16.5 35 19 32.5 20h-1C29 19 25.5 16.5 23 13Z"/><path {...F2} d="M23 13C25.5 16.5 29 19 31.5 20L26 29.5 18 17.5Z"/><path {...F2} d="M41 13C38.5 16.5 35 19 32.5 20L38 29.5 46 17.5Z"/><path {...D} d="M29 25V40l3 4 3-4V25"/><circle {...K} cx="32" cy="30" r="1.3"/><circle {...K} cx="32" cy="36" r="1.3"/></>, // قطري
    omani: <><path {...F} d="M23 15 7 22l4 39h42l4-39-16-7"/><path {...G} d="M13 26c2 10 3 22 3 35M51 26c-2 10-3 22-3 35"/><path d="M23 15c2 6 5 9 9 9s7-3 9-9"/><path {...ST} d="M21.5 18c2.5 6 6 9.5 10.5 9.5s8-3.5 10.5-9.5"/><path {...D} d="M35 23.5c.500 4 .500 7 0 10"/><path {...F2} d="M33.3 33.5h3.4l1 7.5h-5.4Z"/><path {...D} d="M32 24V34"/></>, // عماني
    emirati: <><path {...F} d="M23 15 7 22l4 39h42l4-39-16-7"/><path {...G} d="M13 26c2 10 3 22 3 35M51 26c-2 10-3 22-3 35"/><path d="M23 15c2 6 5 9 9 9s7-3 9-9"/><path {...ST} d="M21.5 18c2.5 6 6 9.5 10.5 9.5s8-3.5 10.5-9.5"/><path {...D} d="M32 24V44"/><path {...F2} d="M30.2 44h3.6l1.2 9.5h-6Z"/><circle {...K} cx="32" cy="43" r="1.5"/></>, // إماراتي
  },
};

/** Whether a built-in option has its drawing (every one does; checked by the tests). */
export function hasStyleDrawing(group: string, option: string): boolean {
  return !!DRAWINGS[group]?.[option];
}

export function StyleDrawing({ group, option, size = 48, className }: {
  group: string;
  option: Pick<StyleOption, 'id' | 'imageUrl'>;
  size?: number;
  className?: string;
}) {
  if (option.imageUrl) {
    return <img src={option.imageUrl} alt="" width={size} height={size} loading="lazy" className={`object-cover rounded-md ${className ?? ''}`} style={{ width: size, height: size }} />;
  }
  const art = DRAWINGS[group]?.[option.id];
  if (!art) return null;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className={className} {...S}>
      {art}
    </svg>
  );
}
