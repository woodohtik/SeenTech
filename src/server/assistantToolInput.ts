// Moved from assistantTools.ts unchanged (seen-reports-by-role-study.md,
// phase 2: room for the branch lock under that file's size cap).

// يزيل الأحرف ذات المعنى الخاص في صياغة PostgREST لـ.or() (فاصلة، أقواس)
// قبل تضمين مُدخَل المستخدم (عبر نموذج اللغة) مباشرة في نص الفلتر -- بلا هذا
// كانت قيمة تحتوي فاصلة/قوس تقدر تكسر بنية الفلتر أو تُضيف شرطاً غير مقصود.
export function sanitizeForOrFilter(value: string): string {
  return value.replace(/[,()]/g, '').slice(0, 200);
}

// حد أقصى سنة واحدة لأي نطاق تاريخي، لمنع استعلامات ضخمة/مكلفة أو تسريب
// كميات كبيرة من البيانات دفعة واحدة.
export function clampDateRange(startDate: string, endDate: string): { start: string; end: string } {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    throw new Error('صيغة التاريخ غير صحيحة، استخدم YYYY-MM-DD');
  }
  const oneYearMs = 366 * 24 * 60 * 60 * 1000;
  if (end.getTime() - start.getTime() > oneYearMs) {
    throw new Error('النطاق الزمني المطلوب أطول من سنة واحدة — رجاءً حدّد نطاقاً أضيق');
  }
  if (end.getTime() < start.getTime()) {
    throw new Error('تاريخ النهاية قبل تاريخ البداية');
  }
  return { start: startDate, end: endDate };
}
