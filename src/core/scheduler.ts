import { PRAYERS, type PrayerEvent, type PrayerTimesMap } from './types';

/** ساعة قابلة للاستبدال في الاختبارات. */
export interface Clock {
  now(): number;
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as NodeJS.Timeout),
};

/** تعيد مواقيت اليوم الذي يحتوي التاريخ الممرَّر (منتصف النهار المحلي). */
export type PrayerSource = (localNoon: Date) => PrayerTimesMap;

function localNoon(nowMs: number, offsetDays: number): Date {
  const d = new Date(nowMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offsetDays, 12, 0, 0, 0);
}

/** تحفظ نتيجة كل يوم لتجنب إعادة الحساب في كل نبضة. */
export function memoizeByDay(source: PrayerSource): PrayerSource {
  const cache = new Map<string, PrayerTimesMap>();
  return (day) => {
    const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`;
    let hit = cache.get(key);
    if (!hit) {
      if (cache.size > 6) cache.clear();
      hit = source(day);
      cache.set(key, hit);
    }
    return hit;
  };
}

/**
 * أقرب صلاة بعد اللحظة الحالية. تفحص الأمس واليوم والغد لتغطية
 * اختلاف المنطقة الزمنية بين الجهاز والموقع (مثل VPN) وتجاوز منتصف الليل.
 */
export function findNextPrayer(nowMs: number, source: PrayerSource): PrayerEvent | undefined {
  let best: PrayerEvent | undefined;
  for (const offset of [-1, 0, 1]) {
    const times = source(localNoon(nowMs, offset));
    for (const prayer of PRAYERS) {
      const at = times[prayer];
      if (at.getTime() > nowMs && (!best || at.getTime() < best.at.getTime())) {
        best = { prayer, at };
      }
    }
  }
  return best;
}

export interface SchedulerHandlers {
  /** حان وقت الصلاة (ضمن مهلة السماح). */
  onPrayer(event: PrayerEvent): void;
  /** فات الوقت بأكثر من مهلة السماح (مثلاً بعد نوم الجهاز) فلا يُرفع أذان متأخر. */
  onMissed?(event: PrayerEvent, lateMs: number): void;
  /** تُستدعى عند كل نبضة لتحديث العرض (شريط الحالة). */
  onUpdate?(next: PrayerEvent | undefined): void;
  onError?(error: unknown): void;
}

export interface SchedulerOptions {
  /** أقصى تأخير مقبول لرفع الأذان. */
  readonly graceMs: number;
  /** أطول فاصل بين نبضتين؛ يكشف خروج الجهاز من السكون وتغيّر الساعة. */
  readonly maxIntervalMs: number;
}

const DEFAULT_OPTIONS: SchedulerOptions = { graceMs: 120_000, maxIntervalMs: 30_000 };
const RETRY_MS = 60_000;

/**
 * مؤقت واحد فقط في أي لحظة. يعمل بنبضات قصيرة (حتى 30 ثانية) ثم يضبط
 * التوقيت الدقيق قرب الصلاة، فيتعافى تلقائياً من سكون الجهاز وتغيير الساعة.
 */
export class PrayerScheduler {
  private timer: unknown;
  private next: PrayerEvent | undefined;
  private running = false;
  private readonly options: SchedulerOptions;

  constructor(
    private source: PrayerSource,
    private readonly handlers: SchedulerHandlers,
    private readonly clock: Clock = systemClock,
    options: Partial<SchedulerOptions> = {},
  ) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  start(): void {
    this.stop();
    this.running = true;
    this.next = undefined;
    this.tick();
  }

  stop(): void {
    this.running = false;
    if (this.timer !== undefined) {
      this.clock.clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  /** يستبدل مصدر المواقيت (عند تغيّر الموقع أو الإعدادات) ويعيد الجدولة. */
  setSource(source: PrayerSource): void {
    this.source = source;
    if (this.running) this.start();
  }

  getNext(): PrayerEvent | undefined {
    return this.next;
  }

  private readonly tick = (): void => {
    this.timer = undefined;
    if (!this.running) return;
    let delay = RETRY_MS;
    try {
      const now = this.clock.now();
      const due = this.next;
      if (due && now >= due.at.getTime()) {
        this.next = undefined;
        const late = now - due.at.getTime();
        if (late <= this.options.graceMs) this.handlers.onPrayer(due);
        else this.handlers.onMissed?.(due, late);
      }
      this.next ??= findNextPrayer(now, this.source);
      this.handlers.onUpdate?.(this.next);
      if (this.next) {
        const remaining = Math.max(this.next.at.getTime() - now, 0);
        delay = Math.min(remaining + 50, this.options.maxIntervalMs);
      }
    } catch (error) {
      this.handlers.onError?.(error);
    }
    if (this.running) this.timer = this.clock.setTimeout(this.tick, delay);
  };
}
