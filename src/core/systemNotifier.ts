import { Buffer } from 'node:buffer';
import { spawn as nodeSpawn } from 'node:child_process';
import { binaryOnPath, type PlayCommand } from './audioPlayer';

const MAX_TITLE = 80;
const MAX_BODY = 240;

/** نص آمن للعرض: بلا محارف تحكم، وبطول محدود. */
export function sanitizeNotificationText(value: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  const clean = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * ويندوز: نافذة صغيرة خاصة بنا في زاوية الشاشة، فوق كل البرامج، لا تسحب التركيز،
 * وتُغلق وحدها أو بالنقر. لا تعتمد على إعدادات إشعارات ويندوز، فتظهر للجميع بنفس الشكل.
 * النص يصل عبر متغيرات بيئة لا عبر نص الأمر، والسكربت يُمرَّر مشفّراً (EncodedCommand).
 * C# بصيغة متوافقة مع مترجم .NET Framework المدمج في ويندوز.
 */
const WINDOWS_POPUP_CSHARP = String.raw`
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public class ZakrnePopup : Form {
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);

  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams {
    get {
      CreateParams cp = base.CreateParams;
      cp.ExStyle |= 0x08000000 | 0x00000008 | 0x00000080; // NOACTIVATE | TOPMOST | TOOLWINDOW
      return cp;
    }
  }

  Timer life; Timer fade; Color border;

  protected override void OnShown(EventArgs e) {
    base.OnShown(e);
    // Show again explicitly: the first ShowWindow of a hidden-started process may be turned into a hide.
    ShowWindow(Handle, 4); // SW_SHOWNOACTIVATE
    SetWindowPos(Handle, new IntPtr(-1), Left, Top, Width, Height, 0x0010 | 0x0040); // TOPMOST, NOACTIVATE|SHOWWINDOW
    life.Start(); fade.Start();
  }

  protected override void OnPaint(PaintEventArgs e) {
    base.OnPaint(e);
    using (Pen p = new Pen(border)) e.Graphics.DrawRectangle(p, 0, 0, Width - 1, Height - 1);
  }

  public static void Run(string title, string body, int seconds, string accentHex, string brand) {
    try { SetProcessDPIAware(); } catch { }
    Application.EnableVisualStyles();
    float s = 1f;
    using (Graphics g = Graphics.FromHwnd(IntPtr.Zero)) { s = g.DpiX / 96f; }
    int W = (int)(380 * s), pad = (int)(18 * s), gap = (int)(6 * s), bar = (int)(4 * s);

    ZakrnePopup f = new ZakrnePopup();
    f.FormBorderStyle = FormBorderStyle.None;
    f.ShowInTaskbar = false;
    f.TopMost = true;
    f.StartPosition = FormStartPosition.Manual;
    f.BackColor = Color.FromArgb(30, 28, 26);
    f.border = Color.FromArgb(60, 55, 50);
    f.Opacity = 0;
    f.Cursor = Cursors.Hand;

    Panel accent = new Panel();
    accent.BackColor = ColorTranslator.FromHtml(accentHex);
    accent.SetBounds(0, 0, W, bar);

    Label t = new Label();
    t.Text = title; t.AutoSize = true; t.RightToLeft = RightToLeft.Yes;
    t.Font = new Font("Segoe UI", 10f, FontStyle.Bold);
    t.ForeColor = Color.FromArgb(232, 160, 150);

    Label b = new Label();
    b.Text = body; b.AutoSize = true; b.RightToLeft = RightToLeft.Yes;
    b.Font = new Font("Segoe UI", 15f);
    b.ForeColor = Color.FromArgb(246, 239, 227);
    b.MaximumSize = new Size(W - 2 * pad, 0);

    Label h = new Label();
    h.Text = brand; h.AutoSize = true; h.RightToLeft = RightToLeft.Yes;
    h.Font = new Font("Segoe UI", 8.5f);
    h.ForeColor = Color.FromArgb(133, 124, 112);

    f.Controls.Add(accent); f.Controls.Add(t); f.Controls.Add(b); f.Controls.Add(h);
    Size ts = t.GetPreferredSize(Size.Empty);
    Size bs = b.GetPreferredSize(new Size(W - 2 * pad, 0));
    Size hs = h.GetPreferredSize(Size.Empty);
    int y = bar + pad;
    t.SetBounds(W - pad - ts.Width, y, ts.Width, ts.Height); y += ts.Height + gap;
    b.SetBounds(W - pad - bs.Width, y, bs.Width, bs.Height); y += bs.Height + gap;
    h.SetBounds(pad, y, hs.Width, hs.Height); y += hs.Height + pad;

    Rectangle wa = Screen.PrimaryScreen.WorkingArea;
    int margin = (int)(16 * s);
    f.SetBounds(wa.Right - W - margin, wa.Bottom - y - margin, W, y);

    EventHandler close = delegate { f.Close(); };
    f.Click += close; t.Click += close; b.Click += close; h.Click += close; accent.Click += close;

    f.life = new Timer();
    f.life.Interval = Math.Max(3, seconds) * 1000;
    f.life.Tick += close;
    f.fade = new Timer();
    f.fade.Interval = 15;
    f.fade.Tick += delegate {
      f.Opacity = Math.Min(1.0, f.Opacity + 0.08);
      if (f.Opacity >= 1.0) f.fade.Stop();
    };
    Application.Run(f);
  }
}
`;

/** إن تعذّرت النافذة (مثلاً سياسة تمنع الترجمة) نرجع لإشعار ويندوز العادي. */
const WINDOWS_TOAST_FALLBACK = [
  '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null',
  '$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)',
  "$nodes = $xml.GetElementsByTagName('text')",
  '$nodes.Item(0).AppendChild($xml.CreateTextNode($env:AZKAR_TITLE)) | Out-Null',
  '$nodes.Item(1).AppendChild($xml.CreateTextNode($env:AZKAR_BODY)) | Out-Null',
  "$appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'",
  '[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show([Windows.UI.Notifications.ToastNotification]::new($xml))',
].join('\n');

const WINDOWS_POPUP_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  `$src = @'\n${WINDOWS_POPUP_CSHARP}\n'@`,
  'try {',
  '  Add-Type -TypeDefinition $src -ReferencedAssemblies System.Windows.Forms, System.Drawing',
  '  [ZakrnePopup]::Run($env:AZKAR_TITLE, $env:AZKAR_BODY, [int]$env:AZKAR_SECONDS, $env:AZKAR_ACCENT, $env:AZKAR_BRAND)',
  '} catch {',
  '  [Console]::Error.WriteLine("popup failed: " + $_.Exception.Message)',
  WINDOWS_TOAST_FALLBACK,
  '}',
].join('\n');

/** PowerShell -EncodedCommand: نص السكربت بترميز UTF-16LE ثم Base64، فلا مشاكل اقتباس. */
export const WINDOWS_POPUP_ENCODED = Buffer.from(WINDOWS_POPUP_SCRIPT, 'utf16le').toString('base64');

export const DEFAULT_POPUP_SECONDS = 15;
const POPUP_ACCENT = '#E4573D';

/** ماك: النص يصل كوسائط للسكربت (argv) لا كجزء من نصه. */
const MAC_SCRIPT = [
  'on run argv',
  'display notification (item 2 of argv) with title (item 1 of argv)',
  'end run',
].join('\n');

export function buildNotifyCommand(
  platform: NodeJS.Platform,
  title: string,
  body: string,
  isAvailable: (bin: string) => boolean,
  seconds = DEFAULT_POPUP_SECONDS,
): PlayCommand | undefined {
  const t = sanitizeNotificationText(title, MAX_TITLE);
  const b = sanitizeNotificationText(body, MAX_BODY);
  if (!t && !b) return undefined;

  if (platform === 'darwin') {
    return { command: 'osascript', args: ['-e', MAC_SCRIPT, t, b] };
  }
  if (platform === 'win32') {
    return {
      command: 'powershell.exe',
      args: ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', WINDOWS_POPUP_ENCODED],
      env: {
        AZKAR_TITLE: t,
        AZKAR_BODY: b,
        AZKAR_SECONDS: String(Math.min(300, Math.max(3, Math.round(seconds)))),
        AZKAR_ACCENT: POPUP_ACCENT,
        AZKAR_BRAND: 'ذكرني',
      },
    };
  }
  if (!isAvailable('notify-send')) return undefined;
  // "--" يمنع تفسير نص يبدأ بشرطة كخيار.
  return { command: 'notify-send', args: ['--app-name=Zakrne', '--urgency=normal', '--', t, b] };
}

export interface NotifierDeps {
  readonly platform: NodeJS.Platform;
  readonly spawn: typeof nodeSpawn;
  readonly isAvailable: (bin: string) => boolean;
  readonly timeoutMs: number;
  /** مدة بقاء نافذة ويندوز بالثواني. */
  readonly seconds: number;
  /** يستقبل سبب الفشل (مختصراً) للتسجيل في قناة الإخراج. */
  readonly onError?: (message: string) => void;
}

/** يرسل إشعاراً للنظام. لا يرمي أبداً؛ يعيد true عند النجاح فقط. */
export function sendSystemNotification(
  title: string,
  body: string,
  deps: Partial<NotifierDeps> = {},
): Promise<boolean> {
  const d: NotifierDeps = {
    platform: process.platform,
    spawn: nodeSpawn,
    isAvailable: binaryOnPath,
    seconds: DEFAULT_POPUP_SECONDS,
    timeoutMs: 0,
    ...deps,
  };
  const command = buildNotifyCommand(d.platform, title, body, d.isAvailable, d.seconds);
  // نافذة ويندوز تبقى مفتوحة طوال مدتها؛ نمهلها مدة العرض + 30 ثانية للتحميل.
  const timeoutMs = d.timeoutMs > 0 ? d.timeoutMs : (d.seconds + 30) * 1000;
  if (!command) return Promise.resolve(false);

  return new Promise<boolean>((resolve) => {
    let done = false;
    let stderr = '';
    const finish = (ok: boolean, reason?: string): void => {
      if (done) return;
      done = true;
      clearTimeout(guard);
      if (!ok) d.onError?.((reason ?? stderr).replace(/\s+/g, ' ').trim().slice(0, 400));
      resolve(ok);
    };
    let child: ReturnType<typeof nodeSpawn>;
    try {
      child = d.spawn(command.command, [...command.args], {
        stdio: ['ignore', 'ignore', 'pipe'],
        windowsHide: true,
        shell: false,
        env: { ...process.env, ...command.env },
      });
    } catch (error) {
      d.onError?.(error instanceof Error ? error.message : String(error));
      return resolve(false);
    }
    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < 2000) stderr += chunk.toString('utf8');
    });
    const guard = setTimeout(() => {
      child.kill();
      finish(false, 'انتهت المهلة');
    }, timeoutMs);
    guard.unref?.();
    child.once('error', (error) => finish(false, error.message));
    child.once('exit', (code) => finish(code === 0, stderr || `exit ${code}`));
  });
}

