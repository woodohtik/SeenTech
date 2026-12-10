import i18n from 'i18next';
import { failed, type PrintOptions, type PrintResult } from '../printManager';
import { RAW_TRANSPORTS, getActivePrinterConfig, printElementViaRawDevice } from './transports';
import { isThermal } from './paperGeometry';

// seen-split-large-files-task.md, wave D: moved out of utils/printManager.ts as it was.

/* ----------------------------------------------------------------
   تفضيل الطباعة الصامتة + قاطع الدائرة (Circuit Breaker)
   ----------------------------------------------------------------
   الطباعة الصامتة كانت مُلغاة سابقاً لسببين مذكورين في ترويسة الملف:
   بطء انتظار فشل المحاولات، واختلاف شكل الفاتورة. نعيدها الآن مع
   ثلاث ضمانات تعالج السببين:

     1) لا تُجرَّب إطلاقاً إن لم تكن هناك طابعة مربوطة فعلياً
        (النوع 'system' = طابعة النظام → مربع الحوار مباشرةً بلا تأخير).
     2) مهلة قصوى صريحة، فلا تتعلّق شاشة الكاشير أبداً.
     3) قاطع دائرة: بعد فشلين متتاليين نتوقف عن المحاولة لبقية الجلسة
        ونذهب لمربع الحوار فوراً — فلا يدفع الكاشير ثمن الانتظار
        في كل فاتورة عندما تكون الطابعة غير متاحة.
*/

const SILENT_PREF_KEY = 'pos_silent_print';
/*
 * 14 ثانية: مسار الوسيط المقترن ينتظر تأكيداً حقيقياً من جهاز الكاشير عبر
 * long-poll، وقد يستغرق عدة ثوانٍ على شبكة بطيئة. مهلة قصيرة (6 ثوانٍ) كانت
 * تنقضي قبل وصول التأكيد فتبدو الطباعة فاشلة وهي ناجحة.
 */
export const SILENT_TIMEOUT_MS = 14000;
export const SILENT_MAX_CONSECUTIVE_FAILURES = 2;

let silentFailureStreak = 0;

/**
 * رمز إلغاء لمهمة الطباعة الصامتة.
 *
 * التمييز بين الحقلين حرج، وأي خلط بينهما يُنتج أحد عيبين خطيرين:
 *
 *  • `dispatched` = البايتات **قد تكون** وصلت الطابعة فعلاً: إما نجح الإرسال،
 *    أو فشل بعد تسليم المهمة للوسيط. في هذه الحالة فقط يُمنع فتح مربع حوار
 *    الطباعة، لأن فتحه يعني إيصالاً مكرراً.
 *    ⚠️ لا يُرفع قبل الإرسال: فشل فوري (جهاز غير موصول، عنوان خاطئ، RawBT
 *    على غير أندرويد) لم يُخرج ورقاً، ويجب أن يفتح مربع الحوار وإلا فُقدت
 *    الفاتورة تماماً.
 *
 *  • `inFlight` = عدد نداءات الإرسال التي لم تُحسم بعد. عند انقضاء المهلة
 *    ووجود نداء معلّق، نُعامله كـ dispatched: قد ينجح بعد لحظات.
 */
export interface SilentPrintToken {
  aborted: boolean;
  dispatched: boolean;
  inFlight: number;
}

/**
 * هل الطباعة الصامتة مفعّلة؟
 * نقوم بفحص ما إذا كان المستخدم قد قام بربط طابعة نشطة (غير طابعة النظام)
 * ونفعلها افتراضياً طالما هناك طابعة حقيقية مرتبطة، إلا إذا عُطّلت صراحة.
 */
export const isSilentPrintEnabled = (): boolean => {
  try {
    const val = localStorage.getItem(SILENT_PREF_KEY);
    if (val === 'false') return false;
    
    // إذا كانت القيمة لم تُحدد بعد، أو حُددت true، نفعّلها افتراضياً طالما هناك طابعة نشطة حقيقية
    const cfg = getActivePrinterConfig();
    return !!cfg && RAW_TRANSPORTS.includes(cfg.transport);
  } catch {
    return false;
  }
};

/** تفعيل/تعطيل الطباعة الصامتة (من صفحة إعدادات الطابعة). */
export const setSilentPrintEnabled = (enabled: boolean): void => {
  try {
    localStorage.setItem(SILENT_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    /* تجاهل */
  }
  resetSilentPrintCircuit();
};

/**
 * إعادة تفعيل المحاولات الصامتة بعد أن أوقفها قاطع الدائرة.
 * تُستدعى عند تغيير الطابعة أو إقران الوسيط أو نجاح اختبار الطباعة.
 */
export const resetSilentPrintCircuit = (): void => {
  silentFailureStreak = 0;
};

/** هل أوقف قاطع الدائرة الطباعة الصامتة في هذه الجلسة؟ */
export const isSilentPrintCircuitOpen = (): boolean =>
  silentFailureStreak >= SILENT_MAX_CONSECUTIVE_FAILURES;

/** تنفيذ وعد بمهلة قصوى — يمنع تعليق شاشة الكاشير على مسار بطيء. */
export const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(i18n.t('printing.errors.timeout_exceeded', { label, ms }))), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });

/**
 * محاولة الطباعة الصامتة قبل اللجوء لمربع الحوار.
 *
 * قيمة الإرجاع تعني:
 *   • `null`        → المسار الصامت لا ينطبق أو فشل قبل تسليم أي بايت.
 *                     آمن أن يفتح المتصل مربع حوار الطباعة.
 *   • `PrintResult` → المهمة تُعتبر مُنجَزة (نجاحاً أو فشلاً)، ولا يجوز
 *                     فتح مربع الحوار بعدها لأن ذلك قد يطبع إيصالاً مكرراً.
 *
 * كل الحالات التي قد تُبطئ الكاشير مقطوعة في الأعلى قبل أي عمل فعلي.
 */
export const attemptSilentPrint = async (
  elementId: string,
  options: PrintOptions
): Promise<PrintResult | null> => {
  // المتصل طلب صراحةً مربع الحوار (اختبار الطباعة في الإعدادات مثلاً)
  if (options.skipRawDevice) return null;
  if (!isSilentPrintEnabled()) return null;

  // فشل مرتين متتاليتين في هذه الجلسة → لا نُضيّع وقت الكاشير مرة أخرى
  if (isSilentPrintCircuitOpen()) return null;

  const cfg = getActivePrinterConfig();
  if (!cfg || !RAW_TRANSPORTS.includes(cfg.transport)) return null;

  // ESC/POS للطابعات الحرارية فقط. الورق العادي يحتاج وضع kiosk أو مربع الحوار.
  const paperSize = options.paperSize || cfg.size || '80mm';
  if (!isThermal(paperSize)) return null;

  const token: SilentPrintToken = { aborted: false, dispatched: false, inFlight: 0 };

  try {
    const res = await withTimeout(
      printElementViaRawDevice(elementId, { ...options, paperSize }, token),
      SILENT_TIMEOUT_MS,
      i18n.t('printing.silent_printing')
    );

    if (res?.ok) {
      silentFailureStreak = 0;
      return res;
    }

    /*
     * `null` = المسار الصامت غير منطبق أصلاً (لا عنصر، أو ورق عادي) وليس فشلاً.
     * احتسابه كفشل كان يفتح قاطع الدائرة بعد حالتين فيُعطّل الطباعة الصامتة
     * لبقية الجلسة بلا أي عطل حقيقي.
     */
    if (!res) return null;

    silentFailureStreak += 1;
    console.warn(
      `[printManager] فشلت الطباعة الصامتة (${silentFailureStreak}/${SILENT_MAX_CONSECUTIVE_FAILURES}): ${
        res.message || 'سبب غير معروف'
      }`
    );

    /*
     * فشل بعد تسليم البايتات فعلاً: قد تكون الفاتورة خرجت. لا نفتح مربع
     * الحوار — نُبلّغ المستخدم ليتحقق بنفسه بدل طباعة إيصال ثانٍ.
     */
    if (token.dispatched) {
      return {
        ...failed('PRN-05'),
        method: res.method || 'none',
        message: i18n.t('printing.errors.sent_without_confirmation'),
        error: res.error,
      };
    }

    return null;
  } catch (e: any) {
    // انقضت المهلة — نُلغي المسار الصامت حتى لا يُرسل بعد فتح مربع الحوار
    token.aborted = true;
    silentFailureStreak += 1;

    console.warn(
      `[printManager] تعذرت الطباعة الصامتة (${silentFailureStreak}/${SILENT_MAX_CONSECUTIVE_FAILURES}):`,
      e?.message || e
    );

    // نداء إرسال ما زال معلّقاً → قد ينجح بعد لحظات، فلا نطبع نسخة ثانية
    if (token.dispatched || token.inFlight > 0) {
      return {
        ...failed('PRN-05'),
        method: 'none',
        message: i18n.t('printing.errors.timed_out_without_confirmation'),
        error: String(e?.message || e),
      };
    }

    return null;
  }
};
