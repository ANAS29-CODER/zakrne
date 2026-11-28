import { spawn as nodeSpawn, type ChildProcess } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import * as path from 'node:path';

export interface PlayCommand {
  readonly command: string;
  readonly args: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
}

export class NoAudioPlayerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NoAudioPlayerError';
  }
}

interface LinuxPlayer {
  readonly bin: string;
  readonly args: readonly string[];
}

const mpg123: LinuxPlayer = { bin: 'mpg123', args: ['-q'] };
const ffplay: LinuxPlayer = { bin: 'ffplay', args: ['-nodisp', '-autoexit', '-loglevel', 'quiet'] };
const mpv: LinuxPlayer = { bin: 'mpv', args: ['--no-video', '--really-quiet'] };
const cvlc: LinuxPlayer = { bin: 'cvlc', args: ['--play-and-exit', '--quiet'] };
const paplay: LinuxPlayer = { bin: 'paplay', args: [] };
const pwPlay: LinuxPlayer = { bin: 'pw-play', args: [] };
const aplay: LinuxPlayer = { bin: 'aplay', args: ['-q'] };

const LINUX_PLAYERS: Readonly<Record<string, readonly LinuxPlayer[]>> = {
  '.mp3': [mpg123, ffplay, mpv, cvlc],
  '.wav': [paplay, pwPlay, aplay, ffplay, mpv, cvlc],
  '.ogg': [ffplay, mpv, paplay, cvlc],
  '.m4a': [ffplay, mpv, cvlc],
};

/**
 * يُمرَّر مسار الملف عبر متغير بيئة لا عبر نص الأمر، فلا يمكن أن يتحول
 * اسم ملف إلى كود PowerShell.
 */
const WINDOWS_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  'Add-Type -AssemblyName PresentationCore',
  '$p = New-Object System.Windows.Media.MediaPlayer',
  '$p.Open([Uri]$env:AZKAR_AUDIO_FILE)',
  '$p.Play()',
  '$i = 0; while (-not $p.NaturalDuration.HasTimeSpan -and $i -lt 100) { Start-Sleep -Milliseconds 100; $i++ }',
  'if ($p.NaturalDuration.HasTimeSpan) { Start-Sleep -Milliseconds ([int]$p.NaturalDuration.TimeSpan.TotalMilliseconds + 400) }',
  '$p.Close()',
].join('; ');

/** يبني أمر التشغيل المناسب للنظام. بدون shell، والوسائط مصفوفة. */
export function buildPlayCommand(
  platform: NodeJS.Platform,
  file: string,
  isAvailable: (bin: string) => boolean,
): PlayCommand | undefined {
  if (platform === 'darwin') return { command: 'afplay', args: [file] };
  if (platform === 'win32') {
    return {
      command: 'powershell.exe',
      args: ['-STA', '-NoProfile', '-NonInteractive', '-Command', WINDOWS_SCRIPT],
      env: { AZKAR_AUDIO_FILE: file },
    };
  }
  const candidates = LINUX_PLAYERS[path.extname(file).toLowerCase()] ?? [];
  for (const player of candidates) {
    if (isAvailable(player.bin)) return { command: player.bin, args: [...player.args, file] };
  }
  return undefined;
}

export function binaryOnPath(bin: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const dirs = (env['PATH'] ?? '').split(path.delimiter).filter(Boolean);
  return dirs.some((dir) => {
    try {
      accessSync(path.join(dir, bin), constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

export interface PlayerDeps {
  readonly platform: NodeJS.Platform;
  readonly spawn: typeof nodeSpawn;
  readonly isAvailable: (bin: string) => boolean;
  /** سقف أمان: نقتل العملية إن علقت. */
  readonly maxPlayMs: number;
}

/** يشغّل ملفاً واحداً في كل مرة عبر مشغّل النظام (بلا أي تبعيات). */
export class SystemAudioPlayer {
  private child: ChildProcess | undefined;
  private readonly deps: PlayerDeps;

  constructor(deps: Partial<PlayerDeps> = {}) {
    this.deps = {
      platform: process.platform,
      spawn: nodeSpawn,
      isAvailable: binaryOnPath,
      maxPlayMs: 10 * 60_000,
      ...deps,
    };
  }

  get isPlaying(): boolean {
    return this.child !== undefined;
  }

  /** تنتهي الوعد عند انتهاء التشغيل أو إيقافه. */
  play(file: string): Promise<void> {
    if (!path.isAbsolute(file)) {
      return Promise.reject(new Error('يجب أن يكون مسار الملف مطلقاً'));
    }
    const command = buildPlayCommand(this.deps.platform, file, this.deps.isAvailable);
    if (!command) {
      return Promise.reject(
        new NoAudioPlayerError('لم يُعثر على مشغّل صوت. ثبّت mpg123 أو ffplay أو mpv.'),
      );
    }

    this.stop();
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const child = this.deps.spawn(command.command, [...command.args], {
        stdio: 'ignore',
        windowsHide: true,
        shell: false,
        env: { ...process.env, ...command.env },
      });
      this.child = child;

      const guard = setTimeout(() => child.kill(), this.deps.maxPlayMs);
      guard.unref?.();

      const finish = (error?: Error): void => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        if (this.child === child) this.child = undefined;
        if (error) reject(error);
        else resolve();
      };
      child.once('error', finish);
      child.once('exit', () => finish());
    });
  }

  stop(): void {
    const child = this.child;
    this.child = undefined;
    if (child && !child.killed) child.kill();
  }

  dispose(): void {
    this.stop();
  }
}
