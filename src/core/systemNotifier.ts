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
 * ويندوز: نمرّر النص عبر متغيرات بيئة، وCreateTextNode يهرّب المحتوى،
 * فلا يتحول أي نص إلى كود. معرّف التطبيق هو معرّف PowerShell المسجَّل في النظام.
 */
const WINDOWS_TOAST_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null',
  '$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)',
  "$nodes = $xml.GetElementsByTagName('text')",
  '$nodes.Item(0).AppendChild($xml.CreateTextNode($env:AZKAR_TITLE)) | Out-Null',
  '$nodes.Item(1).AppendChild($xml.CreateTextNode($env:AZKAR_BODY)) | Out-Null',
  '$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)',
  "$appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'",
  '[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show($toast)',
].join('; ');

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
      args: ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_TOAST_SCRIPT],
      env: { AZKAR_TITLE: t, AZKAR_BODY: b },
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
    timeoutMs: 10_000,
    ...deps,
  };
  const command = buildNotifyCommand(d.platform, title, body, d.isAvailable);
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
    }, d.timeoutMs);
    guard.unref?.();
    child.once('error', (error) => finish(false, error.message));
    child.once('exit', (code) => finish(code === 0, stderr || `exit ${code}`));
  });
}

