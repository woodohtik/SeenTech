import i18n from 'i18next';
import { PrintError, printCodeForTransport, shownPrintMessage, type PrintErrorCode } from '../printError';
import { failed, rasterizeElement, waitForElement, type PrintMethod, type PrintOptions, type PrintPaperSize, type PrintResult } from '../printManager';
import { DOT_WIDTH, isThermal } from './paperGeometry';
import type { SilentPrintToken } from './silentPrint';

// seen-split-large-files-task.md, wave D: moved out of utils/printManager.ts as it was.

/* ================================================================
   2) الطباعة المباشرة (ESC/POS) على جهاز مربوط
   ================================================================ */

export interface ActivePrinterConfig {
  id: string;
  transport:
    | 'usb'
    | 'serial'
    | 'bluetooth'
    | 'network'
    | 'agent'
    | 'relay'
    | 'system';
  size: PrintPaperSize;
  ipAddress?: string;
  port?: string;
  baudRate?: number;
  /** اسم الطابعة في نظام التشغيل — لنوع النقل 'agent' و 'relay' */
  printerName?: string;
}

/** أنواع النقل التي تدعم الإرسال المباشر بأوامر ESC/POS (طباعة صامتة). */
export const RAW_TRANSPORTS = ['usb', 'serial', 'bluetooth', 'network', 'agent', 'relay'];

/** قراءة الطابعة النشطة من التخزين المحلي. */
export const getActivePrinterConfig = (): ActivePrinterConfig | null => {
  try {
    const id = localStorage.getItem('active_printer_id');
    const transport = localStorage.getItem('active_printer_type') as ActivePrinterConfig['transport'] | null;
    if (!id || !transport) return null;

    const size = (localStorage.getItem('active_printer_size') as PrintPaperSize) || '80mm';
    let ipAddress: string | undefined;
    let port: string | undefined;
    let baudRate: number | undefined;
    let printerName: string | undefined;

    try {
      const list = JSON.parse(localStorage.getItem('linked_printers') || '[]');
      const found = Array.isArray(list) ? list.find((p: any) => p.id === id) : null;
      if (found) {
        ipAddress = found.ipAddress;
        port = found.port;
        baudRate = found.baudRate;
        printerName = found.printerName || found.name;
      }
    } catch {
      /* تجاهل */
    }

    return { id, transport, size, ipAddress, port, baudRate, printerName };
  } catch {
    return null;
  }
};

/**
 * بناء ترتيب المحاولات للطباعة الصامتة.
 *
 * الطابعة المختارة أولاً دائماً، ثم مسارات احتياطية **متوافقة مع الجهاز
 * الحالي** فقط. الفكرة أن نظام سين يُستخدم من ويندوز ومن أندرويد على نفس
 * الحساب، ولا يصح أن تتوقف الطباعة لمجرد أن الطابعة المحفوظة تخص الجهاز
 * الآخر.
 *
 * مثال: كاشير حفظ طابعة USB من جهاز ويندوز، ثم فتح النظام من تابلت أندرويد.
 * بدون هذا الترتيب ستفشل الطباعة نهائياً. مع الترتيب: يُجرَّب الوسيط
 * المقترن، فتُطبع الفاتورة على طابعة المتجر نفسها.
 */
/**
 * اسم طابعة نظام التشغيل الصالح للاستخدام مع الوسيط.
 *
 * ⚠️ نقطة دقيقة: لا يصح استخدام `cfg.printerName` لهذا الغرض، لأن
 * `getActivePrinterConfig` تحسبه بـ `found.printerName || found.name`. طابعات
 * USB/بلوتوث/تسلسلي ليس لها `printerName`، فيصبح الاسم هو عنوان الجهاز في
 * المتصفح — مثل "طابعة USB 0416:5011" — وهذا اسم لا وجود له في سبولر
 * ويندوز، فتفشل المهمة. نقرأ الاسم من سجل طابعة نوعها 'relay' فقط، لأن
 * اسمها مأخوذ أصلاً من قائمة طابعات نظام التشغيل.
 */
export const getRelayPrinterName = (cfg: ActivePrinterConfig): string | null => {
  if (cfg.transport === 'relay' && cfg.printerName) return cfg.printerName;

  try {
    const list = JSON.parse(localStorage.getItem('linked_printers') || '[]');
    if (!Array.isArray(list)) return null;
    const entry = list.find((p: any) => p?.type === 'relay' && (p.printerName || p.name));
    return entry ? String(entry.printerName || entry.name) : null;
  } catch {
    return null;
  }
};

export const buildTransportChain = async (
  cfg: ActivePrinterConfig
): Promise<{ chain: ActivePrinterConfig['transport'][]; relayPrinterName: string | null }> => {
  const chain: ActivePrinterConfig['transport'][] = [];
  const push = (t: ActivePrinterConfig['transport']) => {
    if (!chain.includes(t) && RAW_TRANSPORTS.includes(t)) chain.push(t);
  };

  // 1) ما اختاره المستخدم
  push(cfg.transport);

  const platform = await import('../printAndroid');
  const relay = await import('../printRelayClient');

  // 2) الوسيط المقترن — يعمل من أي جهاز، وهو الأكثر موثوقية.
  //    نشترط وجود اسم طابعة حقيقي في نظام التشغيل، لا مجرد عنوان جهاز.
  const relayPrinterName = getRelayPrinterName(cfg);
  if (relay.isRelayPaired() && relayPrinterName) push('relay');

  // 3) طابعة شبكة إن كان عنوانها محفوظاً
  if (cfg.ipAddress) push('network');

  /*
   * لا نضيف 'agent' (الوسيط المحلي على 127.0.0.1) تلقائياً. الوسيط الحالي
   * لم يعد يفتح خادماً محلياً إطلاقاً، فمحاولته تعني انتظار مهلة 2.5 ثانية
   * ثم الفشل — تأخير محسوس في كل فاتورة بلا أي فائدة. يبقى متاحاً فقط إن
   * اختاره المستخدم صراحةً (يدخل عبر push(cfg.transport) أعلاه).
   */

  return { chain, relayPrinterName };
};

/**
 * الطباعة الصامتة: إرسال الفاتورة كصورة نقطية ESC/POS مباشرةً إلى الطابعة
 * بلا أي مربع حوار.
 *
 * تُرجع `null` عندما لا ينطبق المسار الصامت (لا طابعة مربوطة، أو نوع نقل
 * لا يدعم ESC/POS، أو ورق عادي A4/A5) — وعندها يتولّى المتصل فتح مربع
 * حوار الطباعة. تُرجع `{ ok: false }` عندما ينطبق المسار لكنه فشل.
 *
 * لا تُستدعَ مباشرةً من المكوّنات: استخدم `printElementDetailed` فهو يجرّب
 * هذا المسار أولاً ثم يرجع لمربع الحوار تلقائياً.
 */
export const printElementViaRawDevice = async (
  elementId: string,
  options: PrintOptions = {},
  token?: SilentPrintToken
): Promise<PrintResult | null> => {
  const cfg = getActivePrinterConfig();
  if (!cfg) return null;
  if (!RAW_TRANSPORTS.includes(cfg.transport)) return null;

  const element = await waitForElement(elementId);
  if (!element) return null;

  const paperSize = options.paperSize || cfg.size || '80mm';

  // أوامر ESC/POS مخصّصة للطابعات الحرارية فقط.
  // الورق العادي (A4/A5) يجب أن يمر عبر مربع حوار الطباعة / تعريف النظام.
  if (!isThermal(paperSize)) return null;

  const pixelWidth = DOT_WIDTH[paperSize] || 576;
  const copies = Math.max(1, options.copies || 1);

  // الرسم النقطي مرة واحدة فقط — هو أثقل خطوة، ونُعيد استخدامه في كل المحاولات
  let bytes: Uint8Array;
  let discovery: typeof import('../printerDiscovery');

  try {
    discovery = await import('../printerDiscovery');
    const canvas = await rasterizeElement(element, pixelWidth, paperSize);
    bytes = discovery.canvasToEscPosRaster(canvas);
  } catch (e: any) {
    console.warn('[printManager] فشل تحويل الفاتورة إلى صورة للطباعة:', e);
    return {
      ...failed('PRN-04'),
      method: 'none',
      message: shownPrintMessage(e, i18n.t('printing.errors.prepare_direct_failed')),
      error: String(e?.message || e),
    };
  }

  const { chain, relayPrinterName } = await buildTransportChain(cfg);
  const failures: string[] = [];
  // The first failure, as the person sees it (the path they chose comes first).
  let firstShown: { message: string; code: PrintErrorCode } | null = null;

  for (const transport of chain) {
    // انقضت مهلة المتصل → لا نبدأ مساراً جديداً (يمنع إيصالاً مكرراً)
    if (token?.aborted) {
      return {
        ...failed('PRN-05'),
        method: 'none',
        message: i18n.t('printing.errors.silent_cancelled_timeout'),
        error: failures.join(' | ') || 'aborted',
      };
    }

    // كل هذه المسارات تتولى تكرار النسخ داخلياً في نداء واحد
    const handlesCopies = transport === 'relay' || transport === 'network';

    const conn = {
      ipAddress: cfg.ipAddress,
      port: cfg.port,
      baudRate: cfg.baudRate,
      // مسار الوسيط يحتاج اسم طابعة حقيقياً في نظام التشغيل
      printerName: transport === 'relay' ? relayPrinterName || cfg.printerName : cfg.printerName,
      copies: handlesCopies ? copies : 1,
      docName: options.title || 'SEEN POS Receipt',
    };

    /*
     * كل إرسال يمر من هنا حتى نعرف بدقة هل خرج ورق أم لا:
     *   • نجاح            → dispatched = true
     *   • فشل بعد التسليم  → الخطأ يحمل e.dispatched (مسار الوسيط) → true
     *   • فشل فوري        → لا يُلمس dispatched، فيبقى مربع الحوار متاحاً
     */
    const send = async (payload: Uint8Array) => {
      if (token) token.inFlight += 1;
      try {
        await discovery.sendRawToPrinter(cfg.id, transport, payload, conn);
        if (token) token.dispatched = true;
      } catch (e: any) {
        if (token && e?.dispatched) token.dispatched = true;
        throw e;
      } finally {
        if (token) token.inFlight -= 1;
      }
    };

    try {
      if (handlesCopies) {
        await send(bytes);
      } else {
        for (let i = 0; i < copies; i++) {
          if (token?.aborted) break;
          await send(bytes);
        }
      }

      if (options.openCashDrawer) {
        try {
          await discovery.sendRawToPrinter(cfg.id, transport, discovery.openCashDrawerCommand(), {
            ...conn,
            copies: 1,
          });
        } catch {
          /* درج النقود اختياري — لا نُفشل الطباعة بسببه */
        }
      }

      if (failures.length) {
        console.info(`[printManager] نجحت الطباعة عبر "${transport}" بعد فشل: ${failures.join(' | ')}`);
      }

      return {
        ok: true,
        method: `raw-${transport}` as PrintMethod,
        message:
          transport === 'relay'
            ? i18n.t('printing.sent_via_relay')
            : i18n.t('printing.sent_direct'),
      };
    } catch (e: any) {
      const msg = e?.message || String(e);
      failures.push(`${transport}: ${msg}`);
      firstShown ??= {
        message: shownPrintMessage(e, i18n.t('printing.errors.direct_failed_opening_dialog')),
        code: e instanceof PrintError && e.code !== 'PRN-00' ? e.code : printCodeForTransport(transport),
      };
      console.warn(`[printManager] فشل المسار "${transport}":`, msg);
    }
  }

  // فشلت كل المسارات الصامتة → نُرجع أوضح رسالة (الأولى = مسار المستخدم المختار)
  return {
    ...failed(firstShown?.code ?? printCodeForTransport(cfg.transport)),
    method: `raw-${cfg.transport}` as PrintMethod,
    message: firstShown?.message ?? i18n.t('printing.errors.direct_failed_opening_dialog'),
    error: failures.join(' | '),
  };
};

/**
 * فتح درج النقود على الطابعة النشطة (إن كانت مربوطة مباشرة).
 * نجرّب نفس سلسلة المسارات المستخدمة في الطباعة حتى يعمل الدرج من
 * الأندرويد أيضاً عبر الوسيط المقترن.
 */
export const openCashDrawer = async (): Promise<boolean> => {
  const cfg = getActivePrinterConfig();
  if (!cfg || !RAW_TRANSPORTS.includes(cfg.transport)) return false;

  const discovery = await import('../printerDiscovery');
  const command = discovery.openCashDrawerCommand();
  const { chain, relayPrinterName } = await buildTransportChain(cfg);

  for (const transport of chain) {
    try {
      await discovery.sendRawToPrinter(cfg.id, transport, command, {
        ipAddress: cfg.ipAddress,
        port: cfg.port,
        baudRate: cfg.baudRate,
        printerName: transport === 'relay' ? relayPrinterName || cfg.printerName : cfg.printerName,
        copies: 1,
        docName: 'SEEN POS Cash Drawer',
      });
      return true;
    } catch (e) {
      console.warn(`[printManager] تعذر فتح درج النقود عبر "${transport}":`, e);
    }
  }
  return false;
};
