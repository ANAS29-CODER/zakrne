import { systemClock, type Clock } from './scheduler';
import type { PrayerEvent } from './types';

/** يكرر استدعاءً كل فترة. مؤقت واحد، ويُعاد ضبطه بعد انتهاء كل استدعاء. */
export class Repeater {
  private timer: unknown;
  private running = false;
  private intervalMs = 0;

  constructor(
    private readonly callback: () => void | Promise<void>,
    private readonly clock: Clock = systemClock,
    private readonly onError?: (error: unknown) => void,
  ) {}

  start(intervalMs: number): void {
    this.stop();
    this.intervalMs = intervalMs;
    this.running = true;
    this.schedule();
  }

  stop(): void {
    this.running = false;
    if (this.timer !== undefined) {
      this.clock.clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  private schedule(): void {
    this.timer = this.clock.setTimeout(() => {
      this.timer = undefined;
      void this.fire();
    }, this.intervalMs);
  }

  private async fire(): Promise<void> {
    try {
      await this.callback();
    } catch (error) {
      this.onError?.(error);
    } finally {
      if (this.running) this.schedule();
    }
  }
}

/** "HH:MM" إلى دقائق منذ منتصف الليل، أو undefined إن كانت الصيغة غير صالحة. */
export function parseHHMM(value: string): number | undefined {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return undefined;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** هل اللحظة ضمن ساعات الهدوء؟ تدعم المدى الذي يعبر منتصف الليل (23:00 إلى 06:00). */
export function isQuietTime(now: Date, quietStart: string, quietEnd: string): boolean {
  const start = parseHHMM(quietStart);
  const end = parseHHMM(quietEnd);
  if (start === undefined || end === undefined || start === end) return false;
  const minutes = now.getHours() * 60 + now.getMinutes();
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

/** لا نعرض ذكراً قبيل الأذان مباشرة أو بعده مباشرة. */
export function isNearPrayer(
  nowMs: number,
  next: PrayerEvent | undefined,
  lastPrayerMs: number | undefined,
  windowMs = 3 * 60_000,
): boolean {
  if (next && next.at.getTime() - nowMs <= windowMs) return true;
  return lastPrayerMs !== undefined && nowMs - lastPrayerMs <= windowMs;
}
