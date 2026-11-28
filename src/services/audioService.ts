import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { Dhikr } from '../core/catalog';
import { SystemAudioPlayer } from '../core/audioPlayer';
import { generateChimeWav } from '../core/chime';
import { downloadAudio } from '../core/downloader';
import type { FetchPolicy } from '../core/net';
import { HISN_HOSTS } from './contentService';

async function exists(file: string): Promise<boolean> {
  try {
    return (await fs.stat(file)).isFile();
  } catch {
    return false;
  }
}

/** يحدد ملف الصوت ويشغّله. أي فشل في الصوت لا يؤثر على عرض الذكر. */
export class AudioService {
  private readonly player = new SystemAudioPlayer();
  private readonly policy: FetchPolicy = { allowedHosts: HISN_HOSTS, timeoutMs: 15_000 };

  constructor(private readonly storageDir: string) {}

  get isPlaying(): boolean {
    return this.player.isPlaying;
  }

  stop(): void {
    this.player.stop();
  }

  dispose(): void {
    this.player.dispose();
  }

  private async chimePath(): Promise<string> {
    const file = path.join(this.storageDir, 'chime.wav');
    if (!(await exists(file))) {
      await fs.mkdir(this.storageDir, { recursive: true });
      await fs.writeFile(file, generateChimeWav(), { mode: 0o600 });
    }
    return file;
  }

  async playChime(): Promise<void> {
    await this.player.play(await this.chimePath());
  }

  /** ملف المستخدم إن وُجد، وإلا الصوت الرسمي (يُنزَّل مرة واحدة)، وإلا النغمة. */
  async playDhikr(dhikr: Dhikr): Promise<void> {
    if (dhikr.audioFile && path.isAbsolute(dhikr.audioFile) && (await exists(dhikr.audioFile))) {
      return this.player.play(dhikr.audioFile);
    }
    if (dhikr.audioUrl) {
      try {
        const file = await downloadAudio({
          url: dhikr.audioUrl,
          dir: path.join(this.storageDir, 'dhikr'),
          policy: this.policy,
        });
        return this.player.play(file);
      } catch {
        // نرجع للنغمة إن فشل التنزيل.
      }
    }
    await this.playChime();
  }

  async playAdhan(userFile: string): Promise<void> {
    if (userFile && path.isAbsolute(userFile) && (await exists(userFile))) {
      return this.player.play(userFile);
    }
    await this.playChime();
  }

  async clearCache(): Promise<void> {
    await fs.rm(path.join(this.storageDir, 'dhikr'), { recursive: true, force: true });
  }
}
