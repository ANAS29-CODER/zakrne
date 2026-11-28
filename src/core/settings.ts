import { parseCustomAdhkar, type Dhikr } from './catalog';
import { METHOD_CHOICES, type MethodName } from './prayerMethods';
import { parseHHMM } from './reminder';
import {
  PRAYERS,
  ZERO_ADJUSTMENTS,
  type Adjustments,
  type DisplayMode,
  type HighLatitudeSetting,
  type MadhabSetting,
  type PickOrder,
  type PrayerName,
} from './types';

export interface AzkarSettings {
  readonly prayer: {
    readonly enabled: boolean;
    readonly method: MethodName | 'auto';
    readonly madhab: MadhabSetting;
    readonly highLatitudeRule: HighLatitudeSetting;
    readonly adjustments: Adjustments;
  };
  readonly location: {
    readonly mode: 'auto' | 'manual';
    readonly latitude: number | undefined;
    readonly longitude: number | undefined;
  };
  readonly adhan: {
    readonly enabled: boolean;
    readonly prayers: readonly PrayerName[];
    readonly playSound: boolean;
    readonly soundFile: string;
    /** 0 = بلا تكرار. */
    readonly repeatMinutes: number;
    readonly maxRepeats: number;
  };
  readonly reminder: {
    readonly enabled: boolean;
    readonly intervalMinutes: number;
    readonly order: PickOrder;
    readonly playSound: boolean;
    readonly quietStart: string;
    readonly quietEnd: string;
  };
  readonly display: {
    readonly mode: DisplayMode;
    readonly prayerMode: DisplayMode;
    readonly cardSeconds: number;
    /** مدة بقاء إشعار الذكر العائم داخل VS Code. */
    readonly notificationSeconds: number;
    /** إشعار نظام التشغيل عندما تكون نافذة VS Code غير نشطة. */
    readonly systemNotification: 'off' | 'prayer' | 'all';
  };
  readonly content: {
    readonly includeSeed: boolean;
    readonly hisnChapters: readonly number[];
    readonly custom: readonly Dhikr[];
  };
  readonly statusBar: {
    readonly enabled: boolean;
  };
}

/** يقرأ قيمة خام باسم مفتاح بدون البادئة "azkar." (مثل "prayer.method"). */
export type SettingsGetter = (key: string) => unknown;

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function int(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, n));
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function coordinate(value: unknown, min: number, max: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : undefined;
}

function clockString(value: unknown): string {
  return typeof value === 'string' && parseHHMM(value) !== undefined ? value.trim() : '';
}

function adjustments(value: unknown): Adjustments {
  if (typeof value !== 'object' || value === null) return ZERO_ADJUSTMENTS;
  const raw = value as Record<string, unknown>;
  return {
    fajr: int(raw['fajr'], 0, -60, 60),
    dhuhr: int(raw['dhuhr'], 0, -60, 60),
    asr: int(raw['asr'], 0, -60, 60),
    maghrib: int(raw['maghrib'], 0, -60, 60),
    isha: int(raw['isha'], 0, -60, 60),
  };
}

function prayerList(value: unknown): readonly PrayerName[] {
  if (!Array.isArray(value)) return PRAYERS;
  return PRAYERS.filter((p) => value.includes(p));
}

function chapterList(value: unknown): readonly number[] {
  if (!Array.isArray(value)) return [];
  const ids = value.filter((v): v is number => Number.isInteger(v) && v >= 1 && v <= 100_000);
  return [...new Set(ids)].slice(0, 200);
}

/** يحوّل قيماً خاماً (قد تكون خاطئة أو من ملف يدوي) إلى إعدادات صالحة دائماً. */
export function normalizeSettings(get: SettingsGetter): AzkarSettings {
  return {
    prayer: {
      enabled: bool(get('prayer.enabled'), true),
      method: oneOf(get('prayer.method'), METHOD_CHOICES, 'auto'),
      madhab: oneOf(get('prayer.madhab'), ['shafi', 'hanafi'] as const, 'shafi'),
      highLatitudeRule: oneOf(
        get('prayer.highLatitudeRule'),
        ['auto', 'middleOfTheNight', 'seventhOfTheNight', 'twilightAngle'] as const,
        'auto',
      ),
      adjustments: adjustments(get('prayer.adjustments')),
    },
    location: {
      mode: oneOf(get('location.mode'), ['auto', 'manual'] as const, 'auto'),
      latitude: coordinate(get('location.latitude'), -90, 90),
      longitude: coordinate(get('location.longitude'), -180, 180),
    },
    adhan: {
      enabled: bool(get('adhan.enabled'), true),
      prayers: prayerList(get('adhan.prayers')),
      playSound: bool(get('adhan.playSound'), true),
      repeatMinutes: int(get('adhan.repeatMinutes'), 5, 0, 60),
      maxRepeats: int(get('adhan.maxRepeats'), 6, 1, 30),
      soundFile: typeof get('adhan.soundFile') === 'string' ? String(get('adhan.soundFile')).trim() : '',
    },
    reminder: {
      enabled: bool(get('reminder.enabled'), true),
      intervalMinutes: int(get('reminder.intervalMinutes'), 15, 5, 720),
      order: oneOf(get('reminder.order'), ['random', 'sequential'] as const, 'random'),
      playSound: bool(get('reminder.playSound'), true),
      quietStart: clockString(get('reminder.quietStart')),
      quietEnd: clockString(get('reminder.quietEnd')),
    },
    display: {
      mode: oneOf(get('display.mode'), ['card', 'notification'] as const, 'notification'),
      prayerMode: oneOf(get('display.prayerMode'), ['card', 'notification'] as const, 'card'),
      cardSeconds: int(get('display.cardSeconds'), 20, 5, 120),
      notificationSeconds: int(get('display.notificationSeconds'), 7, 3, 60),
      systemNotification: oneOf(get('display.systemNotification'), ['off', 'prayer', 'all'] as const, 'all'),
    },
    content: {
      includeSeed: bool(get('content.includeSeed'), true),
      hisnChapters: chapterList(get('content.hisnChapters')),
      custom: parseCustomAdhkar(get('content.custom')),
    },
    statusBar: {
      enabled: bool(get('statusBar.enabled'), true),
    },
  };
}
