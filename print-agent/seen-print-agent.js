#!/usr/bin/env node
/**
 * ============================================================================
 *  وسيط سين للطباعة  —  SEEN POS Print Agent  (إصدار 2 — اتصال صادر)
 * ============================================================================
 *
 *  ما تغيّر عن الإصدار 1 ولماذا؟
 *  ------------------------------
 *  الإصدار 1 كان يفتح خادماً محلياً على http://127.0.0.1:9110 وينتظر
 *  المتصفح. هذا التصميم توقّف عن العمل في المتصفحات الحديثة:
 *
 *   • Local Network Access (Chrome M130+): الصفحات على الإنترنت ممنوعة من
 *     مخاطبة loopback أو الشبكة المحلية بدون إذن صريح، وترويسة
 *     Access-Control-Allow-Private-Network القديمة لم تعد كافية. الـ fetch
 *     يفشل بـ "Failed to fetch" — وهو ما ظهر للمستخدم كرسالة مضلِّلة:
 *     «الوسيط غير مُشغَّل» رغم أن الوسيط كان يعمل فعلاً.
 *
 *   • Mixed Content: Firefox و Safari يحجبان https ← http://127.0.0.1 كلياً.
 *
 *   • الأندرويد: لا يوجد وسيط محلي إطلاقاً، فلم يكن هناك أي مسار للطباعة
 *     الصامتة من تابلت الكاشير.
 *
 *  الإصدار 2 يقلب اتجاه الاتصال: الوسيط **يتصل خارجاً** بسيرفر سين وينتظر
 *  المهام (long-poll). لا اتصال بـ localhost ⇒ لا mixed content، لا CORS،
 *  لا Local Network Access، ولا حاجة لفتح منفذ في جدار الحماية. والنتيجة أن
 *  الطباعة تعمل من الويندوز ومن الأندرويد بنفس الطريقة.
 *
 *  المتطلبات: Node.js 18+، أو استخدم النسخة المبنيّة seen-print-agent.exe
 *  التي لا تحتاج Node.js إطلاقاً (انظر build-exe.ps1).
 *  البديل بدون أي تنصيب: seen-print-agent.ps1 (PowerShell — موجود في كل ويندوز).
 *
 *  الإصدار 2.1: صفر إعداد يدوي. رابط السيرفر مضبوط افتراضياً على النسخة
 *  السحابية الموحّدة (لا حاجة لسؤال العميل عنه)، وبعد أول اقتران ناجح يسجّل
 *  الوسيط نفسه تلقائياً كمهمة تعمل مع كل تشغيل لويندوز بنافذة مخفية — نقرة
 *  مزدوجة واحدة على الملف، للأبد. لا ملف تنصيب منفصل، لا PowerShell يدوي.
 *
 *  التشغيل (أول مرة فقط — بعدها نقرة مزدوجة على الملف تكفي):
 *      node seen-print-agent.js
 *
 *  الخيارات:
 *      --server=<url>       سيرفر آخر للتجربة: إعداداته منفصلة، واقتران المتجر يبقى كما هو
 *      --printer="الاسم"     الطابعة الافتراضية للوسيط
 *      --log                إظهار تفاصيل كل مهمة
 *      --background          النسخة المخفية التي تطبع (داخلي، عند التشغيل التلقائي)
 *      --reset               تسجيل الجهاز من جديد (لنقله إلى متجر آخر)
 *      --uninstall            إلغاء التشغيل التلقائي مع ويندوز
 * ============================================================================
 */

'use strict';

const os = require('os');
const fs = require('fs');
const net = require('net');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const agent = require('./agentInstance.js');

const VERSION = '3.1.0'; // 3: asks Supabase directly when the server says so (pollMode: direct). 3.1: one working copy
const PLATFORM = process.platform; // 'win32' | 'darwin' | 'linux'
const TASK_NAME = 'SeenPrintAgent';

/*
 * الرابط الافتراضي لنظام سين. أغلب المتاجر تستخدم النسخة السحابية الموحّدة،
 * فلا حاجة لسؤال كل عميل عن رابط لا يعرفه أصلاً. `--server=` يبقى متاحاً
 * لتجاوزه (بيئة تجريبية / staging) عند الحاجة.
 */
const DEFAULT_SERVER_URL = 'https://www.seentech.io';

/* ============================ الخيارات والإعدادات ============================ */

const argOf = (name, fallback = null) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (hit) return hit.slice(name.length + 3);
  return process.argv.includes(`--${name}`) ? true : fallback;
};

const BASE_DIR = path.join(
  process.env.LOCALAPPDATA || process.env.APPDATA || os.homedir(),
  'SeenPrintAgent'
);
const CLI_SERVER = (() => { const v = argOf('server', null); return typeof v === 'string' ? v : ''; })();
const savedServer = () => {
  try { return String(JSON.parse(fs.readFileSync(path.join(BASE_DIR, 'config.json'), 'utf8')).serverUrl || ''); } catch { return ''; }
};
const CONFIG_DIR = agent.configDirFor(BASE_DIR, CLI_SERVER, savedServer(), DEFAULT_SERVER_URL);
/** A test server's agent: no start with Windows, and the shop's own agent is left alone. */
const IS_TRIAL = CONFIG_DIR !== BASE_DIR;
const CONFIG_PATH = path.join(CONFIG_DIR, 'config.json');
const LOG_PATH = path.join(CONFIG_DIR, 'agent.log');

const VERBOSE = argOf('log', false) === true;
// --quiet: the logon tasks of the versions before 3.1 say it.
const QUIET = argOf('background', false) === true || argOf('quiet', false) === true;
const UNINSTALL = argOf('uninstall', false) === true;

const writeLogFile = (line) => {
  try {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    if (fs.existsSync(LOG_PATH) && fs.statSync(LOG_PATH).size > 1024 * 1024) {
      fs.renameSync(LOG_PATH, `${LOG_PATH}.old`);
    }
    fs.appendFileSync(LOG_PATH, `${line}\n`, 'utf8');
  } catch {
    /* تجاهل — قد يكون المجلد غير قابل للكتابة */
  }
};

const log = (...a) => {
  const line = `[${new Date().toLocaleTimeString('ar-SA-u-nu-latn')}] ${a.join(' ')}`;
  writeLogFile(line);
  if (!QUIET) console.log(line);
};
const vlog = (...a) => VERBOSE && log(...a);

const loadConfig = () => {
  try {
    // The PowerShell agent writes the same file with a BOM.
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8').replace(/^\ufeff/, ''));
  } catch {
    return { serverUrl: '', stationId: '', agentToken: '', defaultPrinter: '', autoStartInstalled: false };
  }
};

const saveConfig = (cfg) => {
  try {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
  } catch (e) {
    log('⚠️  تعذر حفظ الإعدادات:', e.message);
  }
};

const config = loadConfig();

{
  if (CLI_SERVER) config.serverUrl = CLI_SERVER.replace(/\/+$/, '');
  const cliPrinter = argOf('printer', null);
  if (typeof cliPrinter === 'string' && cliPrinter) config.defaultPrinter = cliPrinter;
}

if (argOf('reset', false) === true) {
  config.stationId = '';
  config.agentToken = '';
}

if (!config.serverUrl) config.serverUrl = DEFAULT_SERVER_URL;

if (config.serverUrl && !/^https?:\/\//i.test(config.serverUrl)) {
  config.serverUrl = `https://${config.serverUrl}`;
}

/* ============================ أدوات تنفيذ الأوامر ============================ */

const run = (cmd, args, options = {}) =>
  new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { maxBuffer: 16 * 1024 * 1024, windowsHide: true, ...options },
      (err, stdout, stderr) => {
        if (err) {
          err.stdout = String(stdout || '');
          err.stderr = String(stderr || '');
          return reject(err);
        }
        resolve(String(stdout || ''));
      }
    );
  });

const tmpFile = (ext) =>
  path.join(os.tmpdir(), `seen-print-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`);

const safeUnlink = (p) => {
  try {
    fs.unlinkSync(p);
  } catch {
    /* تجاهل */
  }
};

/* ============================================================================
   قائمة الطابعات المثبتة في نظام التشغيل
   ============================================================================ */

const listPrintersWindows = async () => {
  // Win32_Printer يعمل من ويندوز 7 حتى 11 — أوسع توافقاً من Get-Printer
  try {
    const ps = `
$ErrorActionPreference='Stop'
Get-CimInstance -ClassName Win32_Printer | ForEach-Object {
  New-Object PSObject -Property ([ordered]@{
    name = $_.Name; isDefault = [bool]$_.Default; status = $(if($_.WorkOffline){'Offline'}else{'Normal'});
    driver = $_.DriverName; port = $_.PortName
  })
} | ConvertTo-Json -Compress -Depth 3
`;
    const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps]);
    const parsed = JSON.parse(out.trim() || '[]');
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    if (arr.length) return arr;
  } catch (e) {
    vlog('CIM فشل، سيتم تجربة wmic:', e.message);
  }

  // wmic — قديم لكنه موجود على الأنظمة الأقدم
  const out = await run('cmd.exe', ['/c', 'wmic printer get name,default /format:csv']);
  return out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^Node,/i.test(l))
    .map((l) => {
      const parts = l.split(',');
      const isDefault = /true/i.test(parts[1] || '');
      const name = (parts[2] || '').trim();
      return name ? { name, isDefault, status: 'unknown', driver: '', port: '' } : null;
    })
    .filter(Boolean);
};

const listPrintersCups = async () => {
  let defaultName = '';
  try {
    const d = await run('lpstat', ['-d']);
    const m = d.match(/:\s*(\S+)/);
    if (m) defaultName = m[1];
  } catch {
    /* تجاهل */
  }

  const out = await run('lpstat', ['-p']);
  return out
    .split(/\r?\n/)
    .map((l) => l.match(/^printer\s+(\S+)\s+(.*)$/))
    .filter(Boolean)
    .map((m) => ({
      name: m[1],
      isDefault: m[1] === defaultName,
      status: /disabled/i.test(m[2]) ? 'Offline' : 'Normal',
      driver: '',
      port: '',
    }));
};

// الطابعات الوهمية التي لا تُخرج ورقاً — نميّزها حتى لا يربطها المستخدم بالخطأ
const S = '[\\s_-]*';
const VIRTUAL_RE = new RegExp(
  [
    `Microsoft${S}Print${S}to${S}PDF`,
    `Microsoft${S}XPS${S}Document${S}Writer`,
    'OneNote',
    '\\bFax\\b',
    'PDF24',
    `Adobe${S}PDF`,
    'CutePDF',
    'doPDF',
    `Print${S}to${S}File`,
    '\\bXPS\\b',
  ].join('|'),
  'i'
);

const listPrinters = async () => {
  let raw = [];
  try {
    raw = PLATFORM === 'win32' ? await listPrintersWindows() : await listPrintersCups();
  } catch (e) {
    log('⚠️  تعذر قراءة قائمة الطابعات:', e.message);
    return [];
  }

  return raw
    .filter((p) => p && p.name)
    .map((p) => ({
      name: String(p.name),
      isDefault: !!p.isDefault,
      status: String(p.status || 'unknown'),
      driver: String(p.driver || ''),
      port: String(p.port || ''),
      isVirtual: VIRTUAL_RE.test(String(p.name)),
    }));
};

/* ============================================================================
   الطباعة الخام عبر سبولر نظام التشغيل
   ----------------------------------------------------------------------------
   نستخدم تعريف الطابعة الرسمي المثبّت بنوع البيانات "RAW" — لذلك لا تظهر
   مشكلة "Access Denied" التي يواجهها WebUSB (السبولر هو المالك الشرعي
   للجهاز)، ولا حاجة لاستبدال التعريف بـ WinUSB عبر Zadig.
   ============================================================================ */

const RAW_PRINT_PS1 = `param(
  [Parameter(Mandatory=$true)][string]$PrinterName,
  [Parameter(Mandatory=$true)][string]$FilePath,
  [string]$DocName = "SEEN POS Receipt"
)
$ErrorActionPreference = "Stop"

$source = @"
using System;
using System.IO;
using System.Runtime.InteropServices;

public class SeenRawPrinter
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public class DOCINFOW
    {
        [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
    }

    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool OpenPrinter([MarshalAs(UnmanagedType.LPWStr)] string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOW di);

    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);

    private static string Explain(int code, string printerName)
    {
        switch (code)
        {
            case 1801: return "اسم الطابعة \\"" + printerName + "\\" غير موجود في ويندوز.";
            case 5:    return "تم رفض الوصول للطابعة. شغّل الوسيط بنفس حساب المستخدم الذي ثبّت الطابعة.";
            case 1804: return "نوع البيانات RAW غير مدعوم من تعريف هذه الطابعة.";
            case 63:   return "الطابعة مشغولة أو الطابور متوقف. امسح المهام المعلّقة من طابور الطباعة.";
            default:   return "رمز خطأ ويندوز " + code + ".";
        }
    }

    public static void SendFile(string printerName, string filePath, string docName)
    {
        byte[] bytes = File.ReadAllBytes(filePath);
        IntPtr hPrinter = IntPtr.Zero;
        int written = 0;

        DOCINFOW di = new DOCINFOW();
        di.pDocName = docName;
        di.pDataType = "RAW";

        if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero))
            throw new Exception("فشل فتح الطابعة: " + Explain(Marshal.GetLastWin32Error(), printerName));

        try
        {
            if (!StartDocPrinter(hPrinter, 1, di))
                throw new Exception("فشل بدء المستند: " + Explain(Marshal.GetLastWin32Error(), printerName));
            try
            {
                if (!StartPagePrinter(hPrinter))
                    throw new Exception("فشل بدء الصفحة: " + Explain(Marshal.GetLastWin32Error(), printerName));

                IntPtr unmanaged = Marshal.AllocCoTaskMem(bytes.Length);
                try
                {
                    Marshal.Copy(bytes, 0, unmanaged, bytes.Length);
                    if (!WritePrinter(hPrinter, unmanaged, bytes.Length, out written))
                        throw new Exception("فشل إرسال البيانات: " + Explain(Marshal.GetLastWin32Error(), printerName));
                }
                finally { Marshal.FreeCoTaskMem(unmanaged); }
            }
            finally { EndPagePrinter(hPrinter); }
        }
        finally
        {
            EndDocPrinter(hPrinter);
            ClosePrinter(hPrinter);
        }

        if (written != bytes.Length)
            throw new Exception("تم إرسال " + written + " بايت فقط من " + bytes.Length + ".");

        Console.WriteLine("OK " + written);
    }
}
"@

Add-Type -TypeDefinition $source -Language CSharp
[SeenRawPrinter]::SendFile($PrinterName, $FilePath, $DocName)
`;

let cachedPs1Path = null;
const ensurePs1 = () => {
  if (cachedPs1Path && fs.existsSync(cachedPs1Path)) return cachedPs1Path;
  const p = path.join(os.tmpdir(), 'seen-raw-print.ps1');
  fs.writeFileSync(p, RAW_PRINT_PS1, 'utf8');
  cachedPs1Path = p;
  return p;
};

const printRawWindows = async (printerName, buffer, docName) => {
  const dataPath = tmpFile('.bin');
  fs.writeFileSync(dataPath, buffer);
  try {
    const out = await run('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      ensurePs1(),
      '-PrinterName',
      printerName,
      '-FilePath',
      dataPath,
      '-DocName',
      docName,
    ]);
    vlog('نتيجة السبولر:', out.trim());
    return buffer.length;
  } catch (e) {
    const detail = (e.stderr || e.stdout || e.message || '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4)
      .join(' ');
    throw new Error(`فشل الإرسال إلى "${printerName}": ${detail}`);
  } finally {
    safeUnlink(dataPath);
  }
};

const printRawCups = async (printerName, buffer) => {
  const dataPath = tmpFile('.bin');
  fs.writeFileSync(dataPath, buffer);
  try {
    await run('lp', ['-d', printerName, '-o', 'raw', dataPath]);
    return buffer.length;
  } catch (e) {
    throw new Error(`فشل الإرسال إلى "${printerName}" عبر CUPS: ${(e.stderr || e.message || '').trim()}`);
  } finally {
    // نمنح CUPS وقتاً لقراءة الملف قبل حذفه
    setTimeout(() => safeUnlink(dataPath), 5000);
  }
};

const printToSpooler = (printerName, buffer, docName) =>
  PLATFORM === 'win32'
    ? printRawWindows(printerName, buffer, docName)
    : printRawCups(printerName, buffer);

/* ============================================================================
   الطباعة الخام على طابعة شبكة (TCP 9100)
   ----------------------------------------------------------------------------
   الوسيط داخل شبكة المتجر فيستطيع الوصول لعناوين 192.168.x.x التي لا
   يستطيع السيرفر السحابي الوصول إليها.
   ============================================================================ */

const printToTcp = (host, port, buffer, timeoutMs = 8000) =>
  new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;

    const done = (err) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        /* تجاهل */
      }
      err ? reject(err) : resolve(buffer.length);
    };

    socket.setTimeout(timeoutMs);
    socket.once('timeout', () =>
      done(new Error(`انتهت مهلة الاتصال بالطابعة ${host}:${port}. تأكد أنها مشغّلة وعلى نفس الشبكة.`))
    );
    socket.once('error', (e) => {
      const hint =
        e.code === 'ECONNREFUSED'
          ? 'الطابعة رفضت الاتصال — تأكد أن منفذ الطباعة الخام (9100) مفعّل في إعداداتها.'
          : e.code === 'EHOSTUNREACH' || e.code === 'ENETUNREACH'
          ? 'لا يمكن الوصول للطابعة — تأكد أن جهاز الوسيط والطابعة على نفس الشبكة.'
          : e.message;
      done(new Error(`فشل الاتصال بـ ${host}:${port}: ${hint}`));
    });

    socket.connect(port, host, () => {
      socket.write(buffer, (writeErr) => {
        if (writeErr) return done(writeErr);
        setTimeout(() => {
          socket.end();
          done();
        }, 400);
      });
    });
  });

/* ============================================================================
   تنفيذ مهمة طباعة واحدة
   ============================================================================ */

const executeJob = async (job) => {
  const buffer = Buffer.from(String(job.dataBase64 || ''), 'base64');
  if (!buffer.length) throw new Error('بيانات الطباعة فارغة.');

  const copies = Math.min(Math.max(1, Number(job.copies) || 1), 5);
  const docName = String(job.docName || 'SEEN POS Receipt');
  let total = 0;

  if (job.target === 'tcp') {
    const port = Number(job.port) || 9100;
    for (let i = 0; i < copies; i++) total += await printToTcp(String(job.host), port, buffer);
    log(`🖨️  طُبعت مهمة على طابعة الشبكة ${job.host}:${port} (${total} بايت)`);
  } else {
    const printerName = String(job.printer || config.defaultPrinter || '').trim();
    if (!printerName) {
      throw new Error('لم يتم تحديد اسم الطابعة، ولا توجد طابعة افتراضية للوسيط.');
    }
    for (let i = 0; i < copies; i++) total += await printToSpooler(printerName, buffer, docName);
    log(`🖨️  طُبعت مهمة على "${printerName}" (${total} بايت)`);
  }

  return total;
};

/* ============================================================================
   الاتصال بالسيرفر
   ============================================================================ */

const api = async (pathname, { method = 'GET', body = null, headers = {}, timeoutMs = 40_000 } = {}) => {
  const url = `${config.serverUrl}${pathname}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    if (res.status === 204) return { status: 204, data: null };

    let data = null;
    try {
      data = await res.json();
    } catch {
      /* رد بلا JSON */
    }
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
};

/* ============================================================================
   متى الطلب التالي؟ (seen-vercel-usage-print-agent-task.md، المرحلة 2)
   ----------------------------------------------------------------------------
   لا حلقة سريعة أبداً: أي رد بلا مهمة (204، 404، 409، 410، 500، 200 بلا
   مهمة، انقطاع) والطلب التالي بعد ثانيتين على الأقل من بداية الذي قبله.
   الوضع المباشر: كل ثانيتين، 3 ثوانٍ بعد دقيقتين بلا مهام، ثانية بعد مهمة.
   ============================================================================ */
const MIN_GAP_MS = 2_000;
const nextDelayMs = ({ mode, outcome, elapsedMs, idleMs, fails }) => {
  const after = (ms) => Math.max(0, ms - (elapsedMs || 0));
  if (outcome === 'network' || outcome === 'error') return after(Math.min(60_000, Math.max(MIN_GAP_MS, 3_000 * Math.max(1, fails || 1))));
  if (outcome === 'reregister') return after(MIN_GAP_MS);
  if (mode === 'direct') {
    if (outcome === 'job') return after(1_000);
    return after((idleMs || 0) >= 120_000 ? 3_000 : MIN_GAP_MS);
  }
  // The old long poll: a job is followed at once; a reply without one waits
  // until 2 s after the request (a held 25 s poll has waited already).
  if (outcome === 'job') return 0;
  return after(MIN_GAP_MS);
};

/** The direct mode's two calls, with the public key and the station's token. */
const rpc = async (fn, body) => {
  const res = await fetch(`${config.direct.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: config.direct.supabaseAnonKey,
      Authorization: `Bearer ${config.direct.supabaseAnonKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  let data = null;
  try { data = await res.json(); } catch { /* no body */ }
  return { status: res.status, data };
};

const registerStation = async () => {
  const printers = await listPrinters();

  const { status, data } = await api('/api/print/agent/hello', {
    method: 'POST',
    body: {
      stationId: config.stationId || undefined,
      agentToken: config.agentToken || undefined,
      hostname: os.hostname(),
      platform: PLATFORM,
      agentVersion: VERSION,
      printers,
    },
    timeoutMs: 25_000,
  });

  if (status !== 200 || !data?.ok) {
    throw new Error(data?.error || `رفض السيرفر التسجيل (رمز ${status}).`);
  }

  config.stationId = data.stationId;
  config.agentToken = data.agentToken;
  saveConfig(config);
  // The server's word on the mode (not saved: every hello says it again).
  config.direct = data.pollMode === 'direct' && data.supabaseUrl && data.supabaseAnonKey
    ? { supabaseUrl: String(data.supabaseUrl).replace(/\/$/, ''), supabaseAnonKey: String(data.supabaseAnonKey) }
    : null;

  return { pairCode: data.pairCode, resumed: !!data.resumed, printers };
};

/* ============================================================================
   التنصيب التلقائي (مهمة مجدولة تعمل مع تشغيل ويندوز، بنافذة مخفية)
   ----------------------------------------------------------------------------
   لا نطلب من العميل تشغيل ملف "تنصيب" منفصل ولا كتابة رابط السيرفر — تُسجَّل
   المهمة تلقائياً بعد أول اقتران ناجح، فتكفي نقرة مزدوجة واحدة على الملف
   للأبد. الوسيط هو من يقرر مساره التنفيذي بنفسه (node.exe + سكربت، أو ملف
   EXE مستقل مبني بميزة SEA) فلا فرق على العميل أي نسخة يستخدم.
   ============================================================================ */

const isSeaBinary = () => {
  try {
    // node:sea متاح منذ Node 21 — يخبرنا إن كنا نعمل داخل ملف EXE مستقل
    return require('node:sea').isSea();
  } catch {
    return false;
  }
};

/**
 * البرنامج الذي يعمل في الخلفية ومعاملاته. ملف EXE يُنسخ أولاً إلى مجلد
 * الإعدادات: المستخدم يحمّله في «التنزيلات» وقد يحذفه، فيتوقف التشغيل مع ويندوز.
 */
const backgroundCommand = () => {
  const args = ['--background', ...(IS_TRIAL ? [`--server=${config.serverUrl}`] : [])];
  if (!isSeaBinary()) return { exe: process.execPath, args: [require.main?.filename || __filename, ...args] };
  const own = path.join(CONFIG_DIR, `seen-print-agent-${VERSION}.exe`);
  try {
    const size = fs.statSync(process.execPath).size;
    if (path.resolve(own).toLowerCase() !== path.resolve(process.execPath).toLowerCase() && !(fs.existsSync(own) && fs.statSync(own).size === size)) {
      fs.mkdirSync(CONFIG_DIR, { recursive: true });
      fs.copyFileSync(process.execPath, `${own}.tmp`);
      fs.renameSync(`${own}.tmp`, own);
    }
    return { exe: own, args };
  } catch (e) {
    log('⚠️  تعذر نسخ الوسيط إلى مجلده:', e.message);
    return { exe: process.execPath, args };
  }
};

const STARTUP_VBS_NAME = 'SeenPrintAgent.vbs';

/** مجلد بدء التشغيل لحساب المستخدم الحالي — لا يحتاج أي صلاحية خاصة. */
const startupDir = () => {
  const appData = process.env.APPDATA;
  return appData ? path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup') : null;
};

/**
 * تنصيب احتياطي عبر مجلد بدء التشغيل (shell:startup) بدل مهمة مجدولة.
 *
 * بعض الأجهزة تمنع إنشاء مهام مجدولة بسياسة Group Policy (نفس الجهاز الذي
 * فشلت فيه schtasks.exe بـ "Access is denied" هنا)، لكن الكتابة في مجلد
 * بدء التشغيل الخاص بحساب المستخدم عملية ملفات عادية لا تحتاج أي صلاحية
 * إضافية. نستخدم VBScript (‎wscript.exe‎ موجود في كل نسخ ويندوز) بدل ملف
 * .bat أو اختصار عادي لأنه الوحيد الذي يُشغّل الأمر بنافذة مخفية تماماً
 * (المعامل الثالث `0` في ‎Run‎) دون إظهار حتى وميض نافذة عند كل تسجيل دخول.
 */
const installViaStartupFolder = ({ exe, args }) => {
  const dir = startupDir();
  if (!dir) throw new Error('متغيّر البيئة APPDATA غير موجود.');
  fs.mkdirSync(dir, { recursive: true });

  const command = [exe, ...args].map((a) => `"${a}"`).join(' ');
  const vbs = `\ufeffSet WshShell = CreateObject("WScript.Shell")\r\nWshShell.Run "${command.replace(/"/g, '""')}", 0, False\r\n`;
  // UTF-16: wscript reads an Arabic user name in the path right.
  fs.writeFileSync(path.join(dir, STARTUP_VBS_NAME), vbs, 'utf16le');
};

const uninstallStartupFolder = () => {
  const dir = startupDir();
  if (!dir) return;
  const p = path.join(dir, STARTUP_VBS_NAME);
  if (fs.existsSync(p)) fs.unlinkSync(p);
};

/**
 * كل فتح للوسيط يكتب المهمة من جديد: كانت الإعدادات تقول «مفعّل» والمهمة غير
 * موجودة، فلا يعمل الوسيط بعد إعادة تشغيل الجهاز ولا يصلح نفسه.
 */
const ensureAutoStart = async (command) => {
  if (PLATFORM !== 'win32' || IS_TRIAL || config.autoStartOff) return false;

  const xmlPath = tmpFile('.xml');
  try {
    const user = [process.env.USERDOMAIN, os.userInfo().username].filter(Boolean).join('\\');
    fs.writeFileSync(xmlPath, `\ufeff${agent.taskXml({ user, ...command })}`, 'utf16le');
    await run('schtasks.exe', ['/Create', '/TN', TASK_NAME, '/XML', xmlPath, '/F']);
    uninstallStartupFolder();
  } catch (e) {
    log(`⚠️  تعذر إنشاء مهمة مجدولة (${e.message}) — تجربة مجلد بدء التشغيل بديلاً...`);
    try {
      installViaStartupFolder(command);
    } catch (e2) {
      log('⚠️  تعذر تفعيل التشغيل التلقائي مع ويندوز:', e2.message);
      log('   بديل يدوي: أنشئ اختصاراً لهذا الملف داخل المجلد الذي يفتحه  shell:startup  (اكتبه في مربع "تشغيل" بويندوز).');
      return false;
    }
  } finally {
    safeUnlink(xmlPath);
  }
  config.autoStartInstalled = true;
  saveConfig(config);
  return true;
};

/**
 * النسخ المخفية من الإصدارات قبل 3.1 لا تعرف «نسخة واحدة»، فتبقى تسحب المهام
 * بجانب الجديدة. نوقفها بعلامتها ‎--quiet‎ (الجديدة تعمل بـ ‎--background‎).
 */
const stopOldCopies = async () => {
  if (PLATFORM !== 'win32' || IS_TRIAL) return;
  const ps = `Get-CimInstance Win32_Process -Filter "Name LIKE 'seen-print-agent%'" | Where-Object { $_.ProcessId -ne ${process.pid} -and $_.CommandLine -match ' --quiet\s*$' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
  try {
    await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps]);
  } catch (e) {
    vlog('تعذر إيقاف النسخ القديمة:', e.message);
  }
};

/**
 * استنساخ الوسيط فوراً كعملية خلفية مخفية منفصلة (بلا انتظار تسجيل دخول
 * تالٍ لويندوز)، ثم إنهاء العملية المرئية الحالية.
 *
 * لماذا هذا ضروري رغم وجود ensureAutoStart أعلاه؟
 * -------------------------------------------------
 * تسجيل مهمة/اختصار "شغّل عند تسجيل الدخول التالي" لا يبدأ فوراً — يبقى
 * الوسيط المرئي الحالي هو الوحيد الذي يعمل حتى إعادة تشغيل الجهاز. لو
 * أغلق الكاشير هذه النافذة (وهذا متوقّع تماماً — لا يوجد سبب يجعله يتركها
 * مفتوحة طوال اليوم) تتوقف الطباعة فوراً حتى إعادة التشغيل القادمة، رغم
 * أن "التشغيل التلقائي" مُفعَّل. الحل: بمجرد ظهور رمز الاقتران، نُطلق نسخة
 * خلفية مخفية **الآن فوراً** (لا ننتظر شيئاً)، فتستمر الطباعة تعمل بصرف
 * النظر متى أغلق الكاشير هذه النافذة — حتى لو أغلقها بعد ثانية واحدة.
 */
const relaunchHiddenAndDetach = ({ exe, args }) => {
  if (PLATFORM !== 'win32') return false;
  try {
    const { spawn } = require('child_process');
    const child = spawn(exe, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.on('error', (e) => log('⚠️  تعذر تشغيل نسخة خلفية فورية:', e.message));
    child.unref();
    return !!child.pid;
  } catch (e) {
    log('⚠️  تعذر تشغيل نسخة خلفية فورية:', e.message);
    return false;
  }
};

const uninstallAutoStart = async () => {
  let didSomething = false;
  try {
    await run('schtasks.exe', ['/Delete', '/TN', TASK_NAME, '/F']);
    didSomething = true;
  } catch {
    /* لم تكن مهمة مجدولة منصّبة */
  }
  try {
    uninstallStartupFolder();
  } catch {
    /* تجاهل */
  }
  // فتح الوسيط يكتب المهمة من جديد، إلا لمن ألغاها بنفسه.
  config.autoStartOff = true;
  saveConfig(config);
  console.log(didSomething ? '  ✅ تم إلغاء التشغيل التلقائي.' : '  ⚠️  لم يكن الوسيط منصّباً للتشغيل التلقائي.');
};

/* ============================================================================
   الإقلاع والحلقة الرئيسية
   ============================================================================ */

const banner = (pairCode, printers, autoStart, spawnedHidden) => {
  if (QUIET) return;
  console.log('');
  console.log('  ╔══════════════════════════════════════════════════════════╗');
  console.log('  ║           وسيط سين للطباعة  —  SEEN Print Agent          ║');
  console.log('  ╚══════════════════════════════════════════════════════════╝');
  console.log('');
  console.log(`  الإصدار  : ${VERSION}`);
  console.log(`  الجهاز   : ${os.hostname()}  (${PLATFORM})`);
  console.log(`  السيرفر  : ${config.serverUrl}`);
  console.log('');

  if (!printers.length) {
    console.log('  ⚠️  لم يتم العثور على أي طابعة مثبتة في النظام.');
    console.log('     ثبّت تعريف الطابعة أولاً وتأكد أنها تطبع صفحة اختبار.');
  } else {
    console.log(`  الطابعات المثبتة (${printers.length}):`);
    printers.forEach((p) => {
      const tags = [p.isDefault ? 'افتراضية' : null, p.isVirtual ? 'وهمية' : null]
        .filter(Boolean)
        .join(' / ');
      console.log(`    • ${p.name}${tags ? `   [${tags}]` : ''}`);
    });
  }

  console.log('');
  agent.codeLines(pairCode).forEach((l) => console.log(l));
  console.log('');
  console.log('  ✅ الوسيط متصل وينتظر مهام الطباعة.');
  if (autoStart) {
    console.log('  ✅ يعمل تلقائياً مع كل تشغيل لويندوز.');
  }
  if (spawnedHidden) {
    console.log('  ✅ يعمل الآن في الخلفية — أغلق هذه النافذة متى شئت، الطباعة تستمر.');
    console.log('     لرمز جديد (متصفح أو جهاز آخر): اضغط Enter.');
  } else {
    console.log('     اترك هذه النافذة مفتوحة أثناء العمل.  (Ctrl+C للإيقاف)');
  }
  console.log('');
};

const takeLock = () => agent.acquireLock(agent.lockPath(CONFIG_DIR), VERSION, () => {
  log('إصدار أحدث من الوسيط يعمل الآن — هذه النسخة تتوقف.');
  process.exit(0);
});

const registerWithRetry = async () => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await registerStation();
    } catch (e) {
      const wait = Math.min(60, 5 * attempt);
      log(`⚠️  تعذر الاتصال بالسيرفر (${e.message}). إعادة المحاولة بعد ${wait} ثانية.`);
      await new Promise((r) => setTimeout(r, wait * 1000));
    }
  }
};

/** النافذة بعد عرض الرمز: كل Enter رمز جديد (أو نفسه إن كان سارياً). */
const newCodeOnEnter = () => {
  let busy = false;
  process.stdin.on('data', async () => {
    if (busy) return;
    busy = true;
    try {
      adoptSavedStation();
      const again = await registerStation();
      agent.codeLines(again.pairCode).forEach((l) => console.log(l));
    } catch (e) {
      log(`⚠️  تعذر الاتصال بالسيرفر (${e.message}).`);
    }
    busy = false;
  });
};

/** النافذة والنسخة المخفية تتشاركان الإعدادات: من سجّل الجهاز من جديد تتبعه الأخرى. */
const adoptSavedStation = () => {
  const saved = loadConfig();
  if (!saved.stationId || !saved.agentToken || saved.stationId === config.stationId) return;
  config.stationId = saved.stationId;
  config.agentToken = saved.agentToken;
};

const main = async () => {
  if (UNINSTALL) {
    await uninstallAutoStart();
    return;
  }

  if (typeof fetch !== 'function') {
    console.error('');
    console.error('  ❌ إصدار Node.js قديم جداً (fetch غير متاح). ثبّت Node.js 18 أو أحدث،');
    console.error('     أو استخدم النسخة التي لا تحتاج تنصيباً: seen-print-agent.ps1');
    console.error('');
    process.exit(1);
  }

  // النسخة المخفية: واحدة فقط لكل جهاز.
  if (QUIET && !(await takeLock())) return process.exit(0);
  if (QUIET) await stopOldCopies();

  const reg = await registerWithRetry();

  if (!QUIET) {
    // النافذة تعرض الرمز فقط، والنسخة المخفية هي التي تطبع: لا تتأثر الطباعة
    // بإغلاق النافذة، ولا بالضغط داخلها (ويندوز يجمّد البرنامج عندها).
    const command = PLATFORM === 'win32' ? backgroundCommand() : null;
    const autoStart = command ? await ensureAutoStart(command) : false;
    const spawnedHidden = command ? relaunchHiddenAndDetach(command) : false;
    banner(reg.pairCode, reg.printers, autoStart, spawnedHidden);
    if (spawnedHidden) return newCodeOnEnter();
    if (!(await takeLock())) {
      console.log('  الوسيط يعمل من قبل على هذا الجهاز.');
      return process.exit(0);
    }
  }

  let failStreak = 0;
  let lastPrinterNames = reg.printers.map((p) => p.name).join('|');
  let lastPrinterCheck = Date.now();

  // الحلقة الرئيسية: مباشر من Supabase إن قال السيرفر، وإلا long-poll القديم.
  let directFails = 0;
  let lastJobAt = Date.now();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const runJob = async (job, report) => {
    vlog(`استُلمت مهمة ${job.id} (هدف: ${job.target})`);
    let ok = false;
    let error = '';
    let bytes = 0;
    try {
      bytes = await executeJob(job);
      ok = true;
    } catch (e) {
      error = e?.message || 'فشل غير محدد.';
      log(`❌ فشلت المهمة ${job.id}: ${error}`);
    }
    try {
      await report({ ok, error, bytes });
    } catch (e) {
      log(`⚠️  تعذر إبلاغ السيرفر بنتيجة المهمة: ${e.message}`);
    }
    lastJobAt = Date.now();
  };

  const checkPrinters = async () => {
    // كل 5 دقائق: هل تغيّرت الطابعات المثبتة؟
    if (Date.now() - lastPrinterCheck <= 5 * 60_000) return;
    lastPrinterCheck = Date.now();
    const names = (await listPrinters()).map((p) => p.name).join('|');
    if (names !== lastPrinterNames) {
      lastPrinterNames = names;
      log('تغيّرت قائمة الطابعات — يتم تحديث السيرفر.');
      try { await registerStation(); } catch { /* سيُعاد في الدورة القادمة */ }
    }
  };

  for (;;) {
    const mode = config.direct ? 'direct' : 'legacy';
    const startedAt = Date.now();
    let outcome = 'empty';
    adoptSavedStation();
    try {
      if (mode === 'direct') {
        const { status, data } = await rpc('print_agent_claim_job', { p_station_id: config.stationId, p_agent_token: config.agentToken });
        if (status === 200) {
          directFails = 0;
          if (data && data.id) {
            outcome = 'job';
            await runJob(data, ({ ok, error, bytes }) => rpc('print_agent_report_result', {
              p_station_id: config.stationId, p_agent_token: config.agentToken, p_job_id: data.id, p_ok: ok, p_error: error || null, p_bytes: bytes || null,
            }));
          }
        } else {
          // Not a network failure: three in a row and the old path takes over.
          outcome = 'error';
          directFails++;
          if (directFails >= 3) {
            log(`⚠️  الاستماع المباشر يرد ${status} — الرجوع للطريقة القديمة.`);
            config.direct = null;
            directFails = 0;
          }
        }
      } else {
        const { status, data } = await api(
          `/api/print/agent/poll?stationId=${encodeURIComponent(config.stationId)}`,
          { headers: { Authorization: `Bearer ${config.agentToken}` }, timeoutMs: 40_000 }
        );
        if (status === 409) {
          // السيرفر لم يعد يعرف المحطة → نعيد التسجيل
          outcome = 'reregister';
          log('⚠️  السيرفر لم يتعرّف على المحطة — إعادة التسجيل.');
          try {
            const again = await registerStation();
            if (!QUIET) agent.codeLines(again.pairCode).forEach((l) => console.log(l));
          } catch {
            await sleep(10_000);
          }
        } else if (status === 200 && data?.job) {
          failStreak = 0;
          outcome = 'job';
          const job = data.job;
          await runJob(job, ({ ok, error, bytes }) => api('/api/print/agent/result', {
            method: 'POST',
            headers: { Authorization: `Bearer ${config.agentToken}` },
            body: { stationId: config.stationId, jobId: job.id, ok, error, bytes },
            timeoutMs: 20_000,
          }));
        } else if (status === 204 || status === 200) {
          failStreak = 0;
        } else {
          // 404، 410، 500...: ليس انقطاعاً، لكنه ليس مهمة — لا نعيد فوراً أبداً.
          outcome = 'error';
          failStreak++;
        }
      }
      if (outcome !== 'job') await checkPrinters();
    } catch (e) {
      // انتهاء مهلة long-poll متوقع؛ وأي انقطاع آخر يتباطأ تدريجياً.
      if (e?.name === 'AbortError' || e?.name === 'TimeoutError') {
        outcome = 'empty';
      } else {
        outcome = 'network';
        failStreak++;
        log(`⚠️  انقطع الاتصال بالسيرفر (${e.message}). إعادة المحاولة بعد قليل.`);
      }
    }
    const wait = nextDelayMs({ mode, outcome, elapsedMs: Date.now() - startedAt, idleMs: Date.now() - lastJobAt, fails: failStreak });
    if (wait > 0) await sleep(wait);
  }
};

const shutdown = () => {
  console.log('\n  إيقاف وسيط الطباعة...');
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('unhandledRejection', (e) => log('⚠️  خطأ غير معالَج:', e?.message || e));

// The tests load this file for its wait rule, without starting the agent.
if (process.env.SEEN_AGENT_TEST) {
  module.exports = { nextDelayMs };
} else {
  main().catch((e) => {
    console.error('❌ خطأ قاتل في الوسيط:', e?.message || e);
    process.exit(1);
  });
}
