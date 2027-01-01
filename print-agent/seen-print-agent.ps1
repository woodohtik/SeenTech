<#
=============================================================================
  وسيط سين للطباعة  —  SEEN POS Print Agent  (PowerShell / بدون تنصيب)
=============================================================================

  ما هذا؟
  --------
  برنامج صغير يعمل على جهاز الكاشير. يتصل **خارجاً** بسيرفر نظام سين
  وينتظر مهام الطباعة، ثم يطبعها عبر تعريف الطابعة الرسمي في ويندوز —
  طباعة صامتة تماماً بدون أي مربع حوار.

  لماذا اتصال خارجي وليس منفذ محلي؟
  ----------------------------------
  الإصدار السابق كان يستمع على http://127.0.0.1:9110 وينتظر المتصفح.
  هذه الطريقة توقفت عن العمل لأن:

    • Chrome (M130+) يمنع أي صفحة على الإنترنت من مخاطبة loopback أو
      الشبكة المحلية إلا بإذن Local Network Access صريح. الترويسة القديمة
      Access-Control-Allow-Private-Network لم تعد كافية. النتيجة كانت
      "Failed to fetch" الذي ظهر للمستخدم كرسالة «الوسيط غير مُشغَّل».
    • Firefox و Safari يحجبان https ← http://127.0.0.1 حجباً كاملاً
      باعتباره Mixed Content.
    • الأندرويد لا يملك وسيطاً محلياً إطلاقاً.

  بقلب اتجاه الاتصال تنتهي هذه القيود كلها، وتعمل الطباعة من جهاز أندرويد
  في يد الكاشير على طابعة موصولة بكمبيوتر ويندوز في المتجر.

  المتطلبات
  ---------
  • ويندوز 7 أو أحدث. PowerShell مثبّت مسبقاً في كل نسخ ويندوز.
  • لا يحتاج Node.js ولا أي تنصيب ولا صلاحيات مسؤول.
  • الطابعة مثبّتة في ويندوز وتطبع صفحة اختبار من إعدادات ويندوز.

  الإصدار 2.1: صفر إعداد يدوي. الرابط مضبوط افتراضياً على النسخة السحابية
  الموحّدة، وبعد أول اقتران ناجح يُنصّب الوسيط نفسه تلقائياً للعمل مع كل
  تشغيل لويندوز (مهمة مجدولة بنافذة مخفية). نقرة مزدوجة واحدة، للأبد —
  لا حاجة لتشغيل -Install يدوياً ولا لمعرفة رابط السيرفر.

  التشغيل (أول مرة فقط — بعدها نقرة مزدوجة على الملف تكفي)
  -----------------------------------------------------------
      .\seen-print-agent.ps1

  الخيارات
  --------
      -ServerUrl <url>     رابط سين مخصص (نادراً ما يُحتاج — بيئة تجريبية فقط)
      -Printer <name>      الطابعة الافتراضية للوسيط
      -Install             تنصيب يدوي فوري (بلا انتظار أول اقتران)
      -Uninstall           إزالة التشغيل التلقائي
      -Verbose             إظهار تفاصيل كل مهمة

  الإعدادات تُحفظ في: %LOCALAPPDATA%\SeenPrintAgent\config.json
=============================================================================
#>

[CmdletBinding()]
param(
    [string] $ServerUrl = '',
    [string] $Printer   = '',
    [switch] $Install,
    [switch] $Uninstall,
    [switch] $Quiet
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$AGENT_VERSION = '3.1.0'  # 3: asks Supabase directly when the server says so (pollMode: direct). 3.1: one working copy
$CONFIG_DIR    = Join-Path $env:LOCALAPPDATA 'SeenPrintAgent'
$CONFIG_PATH   = Join-Path $CONFIG_DIR 'config.json'
$LOG_PATH      = Join-Path $CONFIG_DIR 'agent.log'
$TASK_NAME     = 'SeenPrintAgent'

# نفس الرابط الافتراضي المضبوط في seen-print-agent.js — أغلب المتاجر على
# النسخة السحابية الموحّدة، فلا داعي لسؤال كل عميل عن رابط لا يعرفه.
$DEFAULT_SERVER_URL = 'https://www.seentech.io'

# TLS 1.2 — ويندوز 7/8 و PowerShell 5.1 يستخدمان افتراضياً بروتوكولات
# قديمة ترفضها السيرفرات الحديثة، فنفرض 1.2 صراحةً.
try {
    [Net.ServicePointManager]::SecurityProtocol =
        [Net.SecurityProtocolType]::Tls12 -bor [Net.ServicePointManager]::SecurityProtocol
} catch { }

# شريط تقدم Invoke-WebRequest يبطئ العمل كثيراً في PowerShell 5.1
$ProgressPreference = 'SilentlyContinue'

#==============================================================================
#  السجل والعرض
#==============================================================================

if (-not (Test-Path $CONFIG_DIR)) {
    New-Item -ItemType Directory -Path $CONFIG_DIR -Force | Out-Null
}

function Write-Log {
    param(
        [string] $Message,
        [ValidateSet('info', 'ok', 'warn', 'error')] [string] $Level = 'info'
    )

    $stamp = Get-Date -Format 'HH:mm:ss'
    $line  = "[$stamp] $Message"

    try {
        # تدوير السجل عند تجاوز 1 ميغابايت حتى لا يكبر بلا حدود
        if ((Test-Path $LOG_PATH) -and (Get-Item $LOG_PATH).Length -gt 1MB) {
            Move-Item $LOG_PATH "$LOG_PATH.old" -Force
        }
        Add-Content -Path $LOG_PATH -Value $line -Encoding UTF8
    } catch { }

    if ($Quiet) { return }

    $color = switch ($Level) {
        'ok'    { 'Green' }
        'warn'  { 'Yellow' }
        'error' { 'Red' }
        default { 'Gray' }
    }
    Write-Host $line -ForegroundColor $color
}

#==============================================================================
#  الإعدادات
#==============================================================================

function Get-Config {
    if (-not (Test-Path $CONFIG_PATH)) {
        return [ordered]@{
            serverUrl          = ''
            stationId          = ''
            agentToken         = ''
            defaultPrinter     = ''
            autoStartInstalled = $false
            autoStartOff       = $false
        }
    }
    try {
        $raw = Get-Content $CONFIG_PATH -Raw -Encoding UTF8
        $obj = $raw | ConvertFrom-Json
        return [ordered]@{
            serverUrl          = [string]$obj.serverUrl
            stationId          = [string]$obj.stationId
            agentToken         = [string]$obj.agentToken
            defaultPrinter     = [string]$obj.defaultPrinter
            autoStartInstalled = [bool]$obj.autoStartInstalled
            autoStartOff       = [bool]($obj.PSObject.Properties['autoStartOff'] -and $obj.autoStartOff)
        }
    } catch {
        Write-Log "ملف الإعدادات تالف، سيتم إنشاء ملف جديد." 'warn'
        return [ordered]@{
            serverUrl = ''; stationId = ''; agentToken = ''; defaultPrinter = ''; autoStartInstalled = $false; autoStartOff = $false
        }
    }
}

function Save-Config {
    param([hashtable] $Config)
    try {
        ($Config | ConvertTo-Json -Depth 4) |
            Set-Content -Path $CONFIG_PATH -Encoding UTF8
    } catch {
        Write-Log "تعذر حفظ الإعدادات: $($_.Exception.Message)" 'warn'
    }
}

#==============================================================================
#  الطباعة الخام عبر سبولر ويندوز  (winspool.drv)
#------------------------------------------------------------------------------
#  هذه هي الطريقة الرسمية لتمرير أوامر ESC/POS عبر السبولر بنوع البيانات
#  "RAW" بحيث لا يعيد تعريف الطابعة تشكيل البايتات.
#  المهم: نستخدم نفس التعريف الرسمي المثبّت — لا حاجة لـ WinUSB أو Zadig،
#  ولا تظهر مشكلة "Access Denied" التي يواجهها WebUSB لأن السبولر هو
#  المالك الشرعي للجهاز.
#==============================================================================

$RawPrinterSource = @'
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

    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterW", SetLastError = true,
        CharSet = CharSet.Unicode, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool OpenPrinter([MarshalAs(UnmanagedType.LPWStr)] string szPrinter,
        out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true,
        ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterW", SetLastError = true,
        CharSet = CharSet.Unicode, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, int level,
        [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOW di);

    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true,
        ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true,
        ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true,
        ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true,
        ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount,
        out int dwWritten);

    // شرح أكواد الأخطاء الشائعة بالعربية بدل رقم مجرد
    private static string Explain(int code, string printerName)
    {
        switch (code)
        {
            case 1801: return "اسم الطابعة \"" + printerName + "\" غير موجود في ويندوز.";
            case 5:    return "تم رفض الوصول للطابعة. شغّل الوسيط بنفس حساب المستخدم الذي ثبّت الطابعة.";
            case 1804: return "نوع البيانات RAW غير مدعوم من تعريف هذه الطابعة.";
            case 63:   return "الطابعة مشغولة أو الطابور متوقف. افتح طابور الطباعة وامسح المهام المعلّقة.";
            case 1784: return "بيانات الطباعة غير صالحة.";
            default:   return "رمز خطأ ويندوز " + code + ".";
        }
    }

    public static int SendBytes(string printerName, byte[] bytes, string docName)
    {
        if (bytes == null || bytes.Length == 0)
            throw new Exception("بيانات الطباعة فارغة.");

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

        return written;
    }
}
'@

if (-not ('SeenRawPrinter' -as [type])) {
    Add-Type -TypeDefinition $RawPrinterSource -Language CSharp
}

#==============================================================================
#  الطباعة الخام على طابعة شبكة  (TCP 9100 / RAW / JetDirect)
#------------------------------------------------------------------------------
#  الوسيط داخل شبكة المتجر، فيستطيع الوصول لعنوان 192.168.x.x الذي لا
#  يستطيع السيرفر السحابي الوصول إليه. لهذا نمرر مهام طابعات الشبكة
#  عبر الوسيط أيضاً.
#==============================================================================

function Send-RawToTcpPrinter {
    param(
        [Parameter(Mandatory)] [string] $TcpHost,
        [Parameter(Mandatory)] [int]    $Port,
        [Parameter(Mandatory)] [byte[]] $Bytes,
        [int] $TimeoutMs = 8000
    )

    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $connect = $client.BeginConnect($TcpHost, $Port, $null, $null)
        if (-not $connect.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) {
            throw "انتهت مهلة الاتصال بالطابعة $TcpHost`:$Port. تأكد أنها مشغّلة وعلى نفس الشبكة."
        }
        $client.EndConnect($connect)

        $client.SendTimeout = $TimeoutMs
        $stream = $client.GetStream()
        $stream.Write($Bytes, 0, $Bytes.Length)
        $stream.Flush()
        # مهلة قصيرة لضمان تفريغ المخزن قبل الإغلاق
        Start-Sleep -Milliseconds 400
        return $Bytes.Length
    } finally {
        try { $client.Close() } catch { }
    }
}

#==============================================================================
#  قائمة الطابعات المثبتة
#==============================================================================

# الطابعات الوهمية التي لا تُخرج ورقاً — نميّزها حتى لا يربطها المستخدم بالخطأ
$VIRTUAL_PRINTER_RE =
    'Microsoft[\s_-]*Print[\s_-]*to[\s_-]*PDF|Microsoft[\s_-]*XPS|OneNote|\bFax\b|' +
    'PDF24|Adobe[\s_-]*PDF|CutePDF|doPDF|Print[\s_-]*to[\s_-]*File|\bXPS\b'

function Get-InstalledPrinters {
    $result = @()

    try {
        $defaultName = ''
        try {
            $def = Get-CimInstance -ClassName Win32_Printer -ErrorAction Stop |
                   Where-Object { $_.Default -eq $true } | Select-Object -First 1
            if ($def) { $defaultName = [string]$def.Name }
        } catch { }

        # Win32_Printer يعمل من ويندوز 7 حتى 11 — أوسع توافقاً من Get-Printer
        $printers = Get-CimInstance -ClassName Win32_Printer -ErrorAction Stop

        foreach ($p in $printers) {
            $name = [string]$p.Name
            if ([string]::IsNullOrWhiteSpace($name)) { continue }

            $result += [ordered]@{
                name      = $name
                isDefault = ($name -eq $defaultName)
                isVirtual = ($name -match $VIRTUAL_PRINTER_RE)
                driver    = [string]$p.DriverName
                port      = [string]$p.PortName
                status    = if ($p.WorkOffline) { 'Offline' } else { 'Normal' }
            }
        }
    } catch {
        Write-Log "تعذر قراءة قائمة الطابعات: $($_.Exception.Message)" 'warn'
    }

    # مسار احتياطي لأنظمة قديمة جداً لا يعمل فيها CIM
    if ($result.Count -eq 0) {
        try {
            Add-Type -AssemblyName System.Drawing -ErrorAction Stop
            foreach ($name in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
                $result += [ordered]@{
                    name = [string]$name; isDefault = $false
                    isVirtual = ([string]$name -match $VIRTUAL_PRINTER_RE)
                    driver = ''; port = ''; status = 'unknown'
                }
            }
        } catch { }
    }

    return $result
}

#==============================================================================
#  تنفيذ مهمة طباعة
#==============================================================================

function Invoke-PrintJob {
    param([Parameter(Mandatory)] $Job, [hashtable] $Config)

    $bytes = [Convert]::FromBase64String([string]$Job.dataBase64)
    if ($bytes.Length -eq 0) { throw 'بيانات الطباعة فارغة.' }

    $copies = 1
    try { $copies = [int]$Job.copies } catch { }
    if ($copies -lt 1) { $copies = 1 }
    if ($copies -gt 5) { $copies = 5 }

    $docName = 'SEEN POS Receipt'
    try { if ($Job.docName) { $docName = [string]$Job.docName } } catch { }

    $total = 0

    if ([string]$Job.target -eq 'tcp') {
        $tcpHost = [string]$Job.host
        $tcpPort = 9100
        try { if ($Job.port) { $tcpPort = [int]$Job.port } } catch { }

        for ($i = 0; $i -lt $copies; $i++) {
            $total += Send-RawToTcpPrinter -TcpHost $tcpHost -Port $tcpPort -Bytes $bytes
        }
        Write-Log "طُبعت مهمة على طابعة الشبكة $tcpHost`:$tcpPort ($total بايت)" 'ok'
    }
    else {
        $printerName = [string]$Job.printer
        if ([string]::IsNullOrWhiteSpace($printerName)) {
            $printerName = [string]$Config.defaultPrinter
        }
        if ([string]::IsNullOrWhiteSpace($printerName)) {
            throw 'لم يتم تحديد اسم الطابعة، ولا توجد طابعة افتراضية للوسيط.'
        }

        for ($i = 0; $i -lt $copies; $i++) {
            $total += [SeenRawPrinter]::SendBytes($printerName, $bytes, $docName)
        }
        Write-Log "طُبعت مهمة على `"$printerName`" ($total بايت)" 'ok'
    }

    return $total
}

#==============================================================================
#  الاتصال بالسيرفر
#==============================================================================

function Invoke-Api {
    param(
        [Parameter(Mandatory)] [string] $Url,
        [string] $Method = 'GET',
        $Body = $null,
        [hashtable] $Headers = @{},
        [int] $TimeoutSec = 40
    )

    $params = @{
        Uri             = $Url
        Method          = $Method
        Headers         = $Headers
        TimeoutSec      = $TimeoutSec
        UseBasicParsing = $true
    }

    if ($null -ne $Body) {
        $params.ContentType = 'application/json; charset=utf-8'
        # نرمّز يدوياً بـ UTF8 — Invoke-WebRequest يفسد العربية افتراضياً
        $json = $Body | ConvertTo-Json -Depth 6 -Compress
        $params.Body = [System.Text.Encoding]::UTF8.GetBytes($json)
    }

    return Invoke-WebRequest @params
}

#==============================================================================
#  متى الطلب التالي؟ (seen-vercel-usage-print-agent-task.md، المرحلة 2)
#  لا حلقة سريعة أبداً: أي رد بلا مهمة والطلب التالي بعد ثانيتين على الأقل
#  من بداية الذي قبله. الوضع المباشر: كل ثانيتين، 3 ثوانٍ بعد دقيقتين بلا
#  مهام، ثانية بعد مهمة. نفس قاعدة seen-print-agent.js.
#==============================================================================
function Get-NextDelayMs {
    param(
        [string] $Mode,
        [string] $Outcome,
        [double] $ElapsedMs = 0,
        [double] $IdleMs = 0,
        [int]    $Fails = 0
    )
    $minGap = 2000
    $target = 0
    if ($Outcome -eq 'network' -or $Outcome -eq 'error') {
        $target = [Math]::Min(60000, [Math]::Max($minGap, 3000 * [Math]::Max(1, $Fails)))
    } elseif ($Outcome -eq 'reregister') {
        $target = $minGap
    } elseif ($Mode -eq 'direct') {
        if ($Outcome -eq 'job') { $target = 1000 }
        elseif ($IdleMs -ge 120000) { $target = 3000 }
        else { $target = $minGap }
    } else {
        if ($Outcome -eq 'job') { return 0 }
        $target = $minGap
    }
    return [int][Math]::Max(0, $target - $ElapsedMs)
}

# The direct mode's two calls, with the public key and the station's token.
function Invoke-Rpc {
    param([string] $Fn, [hashtable] $Body)
    $json = $Body | ConvertTo-Json -Compress
    $res = Invoke-WebRequest -Uri "$($script:Direct.supabaseUrl)/rest/v1/rpc/$Fn" -Method POST -UseBasicParsing -TimeoutSec 15 `
        -Headers @{ apikey = $script:Direct.supabaseAnonKey; Authorization = "Bearer $($script:Direct.supabaseAnonKey)" } `
        -ContentType 'application/json; charset=utf-8' -Body ([System.Text.Encoding]::UTF8.GetBytes($json))
    return $res
}

function Register-Station {
    param([hashtable] $Config)

    $printers = Get-InstalledPrinters
    $body = @{
        stationId    = $Config.stationId
        agentToken   = $Config.agentToken
        hostname     = $env:COMPUTERNAME
        platform     = 'win32'
        agentVersion = $AGENT_VERSION
        printers     = $printers
    }

    $res  = Invoke-Api -Url "$($Config.serverUrl)/api/print/agent/hello" -Method POST -Body $body -TimeoutSec 25
    $data = $res.Content | ConvertFrom-Json

    if (-not $data.ok) { throw "رفض السيرفر التسجيل: $($data.error)" }

    $Config.stationId  = [string]$data.stationId
    $Config.agentToken = [string]$data.agentToken
    Save-Config $Config
    # The server's word on the mode (not saved: every hello says it again).
    if ($data.pollMode -eq 'direct' -and $data.supabaseUrl -and $data.supabaseAnonKey) {
        $script:Direct = @{ supabaseUrl = ([string]$data.supabaseUrl).TrimEnd('/'); supabaseAnonKey = [string]$data.supabaseAnonKey }
    } else {
        $script:Direct = $null
    }

    return @{
        pairCode = [string]$data.pairCode
        resumed  = [bool]$data.resumed
        printers = $printers
    }
}

#==============================================================================
#  التنصيب / الإزالة  (مهمة مجدولة تعمل مع تشغيل ويندوز)
#==============================================================================

$STARTUP_VBS_NAME = 'SeenPrintAgent.vbs'

function Get-StartupDir {
    if (-not $env:APPDATA) { return $null }
    Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Startup'
}

<#
  تنصيب احتياطي عبر مجلد بدء التشغيل (shell:startup) بدل مهمة مجدولة.
  بعض الأجهزة تمنع إنشاء مهام مجدولة بسياسة Group Policy، لكن الكتابة في
  مجلد بدء التشغيل الخاص بحساب المستخدم عملية ملفات عادية لا تحتاج أي
  صلاحية إضافية. VBScript (wscript.exe موجود في كل نسخ ويندوز) هو الوحيد
  الذي يُشغّل الأمر بنافذة مخفية تماماً (المعامل الثالث 0 في Run) دون
  إظهار حتى وميض نافذة عند كل تسجيل دخول.
#>
function Install-StartupFolder {
    param([string] $Url)

    $dir = Get-StartupDir
    if (-not $dir) { throw 'متغيّر البيئة APPDATA غير موجود.' }
    New-Item -ItemType Directory -Path $dir -Force | Out-Null

    $arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`" -Quiet"
    if ($Url) { $arguments += " -ServerUrl `"$Url`"" }
    $command = "powershell.exe $arguments".Replace('"', '""')

    $vbsPath = Join-Path $dir $STARTUP_VBS_NAME
    @"
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "$command", 0, False
"@ | Set-Content -Path $vbsPath -Encoding ASCII
}

function Uninstall-StartupFolder {
    $dir = Get-StartupDir
    if (-not $dir) { return }
    $vbsPath = Join-Path $dir $STARTUP_VBS_NAME
    if (Test-Path $vbsPath) { Remove-Item $vbsPath -Force -ErrorAction SilentlyContinue }
}

function Install-AutoStart {
    param([string] $Url, [switch] $Silent)

    $scriptPath = $PSCommandPath
    $arguments  = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$scriptPath`" -Quiet"
    if ($Url) { $arguments += " -ServerUrl `"$Url`"" }

    try {
        # schtasks متاح في كل نسخ ويندوز — أوثق من Register-ScheduledTask
        # الذي لا يوجد في PowerShell 2.0/ويندوز 7.
        # ⚠️ فشل برنامج خارجي لا يُطلق استثناءً في PowerShell تلقائياً — لولا
        # فحص $LASTEXITCODE هنا صراحةً لظننا التنصيب نجح دائماً حتى لو رفض
        # schtasks الطلب (مثال: "Access is denied").
        & schtasks.exe /Create /TN $TASK_NAME /SC ONLOGON /RL LIMITED /F `
            /TR "powershell.exe $arguments" | Out-Null
        if ($LASTEXITCODE -ne 0) {
            throw "schtasks.exe أعاد رمز الخروج $LASTEXITCODE"
        }

        if (-not $Silent) {
            Write-Host ''
            Write-Host '  ✅ تم تنصيب الوسيط للتشغيل التلقائي مع ويندوز (مهمة مجدولة).' -ForegroundColor Green
            Write-Host "     اسم المهمة: $TASK_NAME" -ForegroundColor Gray
            Write-Host '     للإزالة:  .\seen-print-agent.ps1 -Uninstall' -ForegroundColor Gray
            Write-Host ''
        }
        return $true
    } catch {
        $schtasksError = $_.Exception.Message
        try {
            Install-StartupFolder -Url $Url
            if (-not $Silent) {
                Write-Host ''
                Write-Host '  ✅ تم تنصيب الوسيط للتشغيل التلقائي مع ويندوز (مجلد بدء التشغيل).' -ForegroundColor Green
                Write-Host "     (تعذّرت المهمة المجدولة: $schtasksError)" -ForegroundColor Gray
                Write-Host ''
            } else {
                Write-Log "تعذرت المهمة المجدولة ($schtasksError) — استُخدم مجلد بدء التشغيل بديلاً." 'warn'
            }
            return $true
        } catch {
            if (-not $Silent) {
                Write-Host ''
                Write-Host "  ❌ فشل التنصيب: $($_.Exception.Message)" -ForegroundColor Red
                Write-Host '     بديل يدوي: انسخ اختصاراً للملف إلى المجلد الذي يفتحه  shell:startup' -ForegroundColor Yellow
                Write-Host ''
            } else {
                Write-Log "تعذر تفعيل التشغيل التلقائي مع ويندوز: $($_.Exception.Message)" 'warn'
                Write-Log '  بديل يدوي: انسخ اختصاراً لهذا الملف إلى المجلد الذي يفتحه  shell:startup' 'warn'
            }
            return $false
        }
    }
}

function Uninstall-AutoStart {
    $didSomething = $false
    try {
        & schtasks.exe /Delete /TN $TASK_NAME /F | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "schtasks.exe أعاد رمز الخروج $LASTEXITCODE" }
        $didSomething = $true
    } catch {
        # لم تكن مهمة مجدولة منصّبة
    }
    Uninstall-StartupFolder
    if ($didSomething) {
        Write-Host '  ✅ تم إلغاء التشغيل التلقائي.' -ForegroundColor Green
    } else {
        Write-Host '  ⚠️  لم يكن الوسيط منصّباً للتشغيل التلقائي.' -ForegroundColor Yellow
    }
}

#==============================================================================
#  البداية
#==============================================================================

$config = Get-Config

if ($Uninstall) {
    Uninstall-AutoStart
    $config.autoStartInstalled = $false
    $config.autoStartOff = $true
    Save-Config $config
    return
}

# رابط السيرفر: من الوسيط الحالي، أو المحفوظ، أو الرابط الافتراضي (لا نسأل العميل)
if ($ServerUrl) { $config.serverUrl = $ServerUrl.TrimEnd('/') }
if ($Printer)   { $config.defaultPrinter = $Printer }

if (-not $config.serverUrl) { $config.serverUrl = $DEFAULT_SERVER_URL }

if ($config.serverUrl -notmatch '^https?://') {
    $config.serverUrl = "https://$($config.serverUrl)"
}

Save-Config $config

if ($Install) {
    if (Install-AutoStart -Url $config.serverUrl) {
        $config.autoStartInstalled = $true
        Save-Config $config
    }
    return
}

#------------------------------------------------------------------------------
#  الترويسة
#------------------------------------------------------------------------------

if (-not $Quiet) {
    Write-Host ''
    Write-Host '  ╔══════════════════════════════════════════════════════════╗' -ForegroundColor Cyan
    Write-Host '  ║           وسيط سين للطباعة  —  SEEN Print Agent          ║' -ForegroundColor Cyan
    Write-Host '  ╚══════════════════════════════════════════════════════════╝' -ForegroundColor Cyan
    Write-Host ''
    Write-Host "  الإصدار  : $AGENT_VERSION"
    Write-Host "  الجهاز   : $env:COMPUTERNAME"
    Write-Host "  السيرفر  : $($config.serverUrl)"
    Write-Host ''
}

#------------------------------------------------------------------------------
#  نسخة واحدة تطبع لكل جهاز: من يمسك هذا الاسم (نفس اسم نسخة EXE، agentInstance.js)
#------------------------------------------------------------------------------

function Get-LockName {
    param([string] $Dir)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $hash = $sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes([IO.Path]::GetFullPath($Dir).ToLowerInvariant()))
    return 'seen-print-agent-' + (-join ($hash | ForEach-Object { $_.ToString('x2') })).Substring(0, 24)
}

function Get-AgentLock {
    try {
        return New-Object System.IO.Pipes.NamedPipeServerStream((Get-LockName $CONFIG_DIR), [System.IO.Pipes.PipeDirection]::InOut, 1)
    } catch { return $null }
}

$agentLock = $null
if ($Quiet) {
    $agentLock = Get-AgentLock
    if ($null -eq $agentLock) { return }
}

#------------------------------------------------------------------------------
#  التسجيل مع إعادة المحاولة بتباطؤ تدريجي
#------------------------------------------------------------------------------

$registration = $null
$attempt = 0

while ($null -eq $registration) {
    $attempt++
    try {
        $registration = Register-Station $config
    } catch {
        $wait = [Math]::Min(60, 5 * $attempt)
        Write-Log "تعذر الاتصال بالسيرفر ($($_.Exception.Message)). إعادة المحاولة بعد $wait ثانية." 'warn'
        Start-Sleep -Seconds $wait
    }
}

# كل فتح يكتب التشغيل التلقائي من جديد: كانت الإعدادات تقول «مفعّل» والمهمة غير موجودة.
$justInstalled = $false
if (-not $Quiet -and -not $config.autoStartOff) {
    if (Install-AutoStart -Url $config.serverUrl -Silent) {
        $config.autoStartInstalled = $true
        Save-Config $config
        $justInstalled = $true
    }
}

<#
  نسخة خلفية مخفية تعمل من الآن فوراً، لا تنتظر تسجيل الدخول القادم.
  بدون هذا: لو أغلق الكاشير هذه النافذة (متوقّع تماماً — لا سبب يجعله
  يتركها مفتوحة طوال اليوم) تتوقف الطباعة فوراً حتى إعادة التشغيل القادمة،
  رغم أن "التشغيل التلقائي" مُفعَّل لتشغيل لاحق فقط.
#>
$spawnedHidden = $false
if (-not $Quiet) {
    try {
        $bgArgs = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`" -Quiet"
        Start-Process -FilePath 'powershell.exe' -ArgumentList $bgArgs -WindowStyle Hidden | Out-Null
        $spawnedHidden = $true
    } catch {
        Write-Log "تعذر تشغيل نسخة خلفية فورية: $($_.Exception.Message)" 'warn'
    }
}

if (-not $Quiet) {
    $printers = $registration.printers
    if ($printers.Count -eq 0) {
        Write-Host '  ⚠️  لم يتم العثور على أي طابعة مثبتة في ويندوز.' -ForegroundColor Yellow
        Write-Host '     ثبّت تعريف الطابعة أولاً وتأكد أنها تطبع صفحة اختبار.' -ForegroundColor Yellow
    } else {
        Write-Host "  الطابعات المثبتة ($($printers.Count)):" -ForegroundColor Gray
        foreach ($p in $printers) {
            $tags = @()
            if ($p.isDefault) { $tags += 'افتراضية' }
            if ($p.isVirtual) { $tags += 'وهمية' }
            $suffix = if ($tags.Count) { "   [$($tags -join ' / ')]" } else { '' }
            Write-Host "    • $($p.name)$suffix" -ForegroundColor Gray
        }
    }

    Write-Host ''
    if ($registration.pairCode) {
        Write-Host '  ┌────────────────────────────────────────────────────────┐' -ForegroundColor Green
        Write-Host '  │  رمز الاقتران — أدخله في: إعدادات الطابعة ← اقتران     │' -ForegroundColor Green
        Write-Host '  │                                                        │' -ForegroundColor Green
        Write-Host ("  │                    {0,-8}                            │" -f $registration.pairCode) -ForegroundColor White
        Write-Host '  └────────────────────────────────────────────────────────┘' -ForegroundColor Green
        Write-Host '  الرمز يعمل مرة واحدة، خلال 10 دقائق. لرمز جديد: شغّل الملف مرة أخرى.' -ForegroundColor Gray
    } else {
        Write-Host '  هذا الجهاز مقترن من قبل، وما عند السيرفر رمز جديد له الآن.' -ForegroundColor Yellow
    }
    Write-Host ''
    Write-Host '  ✅ الوسيط متصل وينتظر مهام الطباعة.' -ForegroundColor Green
    if ($justInstalled) {
        Write-Host '  ✅ تم تفعيله للعمل التلقائي مع كل تشغيل لويندوز.' -ForegroundColor Green
    }
    if ($spawnedHidden) {
        Write-Host '  ✅ يعمل الآن أيضاً كعملية خلفية مخفية — أغلق هذه النافذة متى شئت،' -ForegroundColor Green
        Write-Host '     الطباعة ستستمر بلا انقطاع.' -ForegroundColor Gray
    } else {
        Write-Host '     اترك هذه النافذة مفتوحة أثناء العمل.  (Ctrl+C للإيقاف)' -ForegroundColor Gray
    }
    Write-Host ''
}

Write-Log 'الوسيط جاهز.' 'ok'

# النافذة تعرض الرمز فقط، والنسخة المخفية هي التي تطبع.
if ($spawnedHidden) {
    Read-Host '  اضغط Enter لإغلاق هذه النافذة' | Out-Null
    return
}
if ($null -eq $agentLock) {
    $agentLock = Get-AgentLock
    if ($null -eq $agentLock) { Write-Log 'الوسيط يعمل من قبل على هذا الجهاز.' 'warn'; return }
}

#------------------------------------------------------------------------------
#  الحلقة الرئيسية: انتظار المهام (long-poll)
#------------------------------------------------------------------------------

$pollUrl        = "$($config.serverUrl)/api/print/agent/poll?stationId=$($config.stationId)"
$resultUrl      = "$($config.serverUrl)/api/print/agent/result"
$authHeaders    = @{ Authorization = "Bearer $($config.agentToken)" }
$failStreak     = 0
$lastPrinterHash = ''

# بصمة قائمة الطابعات — نُحدّث السيرفر فقط عند التغيير الفعلي
function Get-PrinterHash {
    $names = (Get-InstalledPrinters | ForEach-Object { $_.name }) -join '|'
    return $names
}
$lastPrinterHash = Get-PrinterHash
$lastPrinterCheck = Get-Date

$directFails = 0
$lastJobAt = Get-Date

function Invoke-AgentJob {
    param($Job, [scriptblock] $Report)
    Write-Log "استُلمت مهمة $($Job.id) (هدف: $($Job.target))" 'info'
    $ok = $false; $err = ''; $bytes = 0
    try {
        $bytes = Invoke-PrintJob -Job $Job -Config $config
        $ok = $true
    } catch {
        $err = $_.Exception.Message
        Write-Log "فشلت المهمة $($Job.id): $err" 'error'
    }
    try { & $Report $ok $err $bytes | Out-Null } catch {
        Write-Log "تعذر إبلاغ السيرفر بنتيجة المهمة: $($_.Exception.Message)" 'warn'
    }
    $script:lastJobAt = Get-Date
}

while ($true) {
    $mode = if ($script:Direct) { 'direct' } else { 'legacy' }
    $startedAt = Get-Date
    $outcome = 'empty'
    try {
        if ($mode -eq 'direct') {
            $res = Invoke-Rpc -Fn 'print_agent_claim_job' -Body @{ p_station_id = $config.stationId; p_agent_token = $config.agentToken }
            $directFails = 0
            $job = $null
            if ($res.Content -and $res.Content.Trim() -ne 'null') { $job = $res.Content | ConvertFrom-Json }
            if ($job -and $job.id) {
                $outcome = 'job'
                $jobId = $job.id
                Invoke-AgentJob -Job $job -Report {
                    param($ok, $err, $bytes)
                    Invoke-Rpc -Fn 'print_agent_report_result' -Body @{ p_station_id = $config.stationId; p_agent_token = $config.agentToken; p_job_id = $jobId; p_ok = $ok; p_error = $err; p_bytes = $bytes }
                }
            }
        } else {
            $res = Invoke-Api -Url $pollUrl -Method GET -Headers $authHeaders -TimeoutSec 40
            $failStreak = 0
            if ($res.StatusCode -ne 204 -and $res.Content) {
                $data = $res.Content | ConvertFrom-Json
                if ($data.ok -and $data.job) {
                    $outcome = 'job'
                    $job = $data.job
                    Invoke-AgentJob -Job $job -Report {
                        param($ok, $err, $bytes)
                        Invoke-Api -Url $resultUrl -Method POST -Headers $authHeaders -TimeoutSec 20 -Body @{
                            stationId = $config.stationId; jobId = $job.id; ok = $ok; error = $err; bytes = $bytes
                        }
                    }
                }
            }
        }

        if ($outcome -ne 'job' -and ((Get-Date) - $lastPrinterCheck -gt [TimeSpan]::FromMinutes(5))) {
            # كل 5 دقائق: هل تغيّرت الطابعات المثبتة؟
            $lastPrinterCheck = Get-Date
            $hash = Get-PrinterHash
            if ($hash -ne $lastPrinterHash) {
                $lastPrinterHash = $hash
                Write-Log 'تغيّرت قائمة الطابعات — يتم تحديث السيرفر.' 'info'
                try { Register-Station $config | Out-Null } catch { }
            }
        }
    }
    catch {
        $status = 0
        try { $status = [int]$_.Exception.Response.StatusCode } catch { }
        $isTimeout = $_.Exception.Message -match 'timed out|timeout|operation has timed out'

        if ($mode -eq 'direct' -and $status -gt 0) {
            # Not a network failure: three in a row and the old path takes over.
            $outcome = 'error'
            $directFails++
            if ($directFails -ge 3) {
                Write-Log "الاستماع المباشر يرد $status — الرجوع للطريقة القديمة." 'warn'
                $script:Direct = $null
                $directFails = 0
            }
        } elseif ($status -eq 409) {
            # 409 = السيرفر لا يعرف هذه المحطة (أعيد تشغيله مثلاً) → نعيد التسجيل
            $outcome = 'reregister'
            Write-Log 'السيرفر لم يتعرّف على المحطة — إعادة التسجيل.' 'warn'
            try {
                $reg = Register-Station $config
                $pollUrl     = "$($config.serverUrl)/api/print/agent/poll?stationId=$($config.stationId)"
                $authHeaders = @{ Authorization = "Bearer $($config.agentToken)" }
                Write-Log "تمت إعادة التسجيل. رمز الاقتران: $($reg.pairCode)" 'ok'
                if (-not $Quiet) {
                    Write-Host ''
                    Write-Host "  ⚠️  رمز اقتران جديد: $($reg.pairCode)" -ForegroundColor Yellow
                    Write-Host '     أعد الاقتران من إعدادات الطابعة في النظام.' -ForegroundColor Yellow
                    Write-Host ''
                }
            } catch {
                Start-Sleep -Seconds 10
            }
        } elseif ($isTimeout) {
            # انتهاء مهلة long-poll متوقع
            $outcome = 'empty'
        } elseif ($status -gt 0) {
            # 404، 410، 500...: ليس انقطاعاً، لكنه ليس مهمة — لا نعيد فوراً أبداً.
            $outcome = 'error'
            $failStreak++
        } else {
            $outcome = 'network'
            $failStreak++
            Write-Log "انقطع الاتصال بالسيرفر ($($_.Exception.Message)). إعادة المحاولة بعد قليل." 'warn'
        }
    }
    $wait = Get-NextDelayMs -Mode $mode -Outcome $outcome -ElapsedMs ((Get-Date) - $startedAt).TotalMilliseconds -IdleMs ((Get-Date) - $lastJobAt).TotalMilliseconds -Fails $failStreak
    if ($wait -gt 0) { Start-Sleep -Milliseconds $wait }
}
