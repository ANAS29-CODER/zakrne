/** الصلوات الخمس التي تُجدول لها التنبيهات. الشروق للعرض فقط. */
export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type PrayerName = (typeof PRAYERS)[number];
export type TimeKey = PrayerName | 'sunrise';
export type PrayerTimesMap = Readonly<Record<TimeKey, Date>>;

export const TIME_ORDER: readonly TimeKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const PRAYER_LABELS: Readonly<Record<TimeKey, string>> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

export interface GeoPoint {
  readonly latitude: number;
  readonly longitude: number;
}

export interface PrayerEvent {
  readonly prayer: PrayerName;
  readonly at: Date;
}

/** تعديل بالدقائق لكل صلاة. */
export type Adjustments = Readonly<Record<PrayerName, number>>;

export const ZERO_ADJUSTMENTS: Adjustments = {
  fajr: 0,
  dhuhr: 0,
  asr: 0,
  maghrib: 0,
  isha: 0,
};

export type MadhabSetting = 'shafi' | 'hanafi';
export type HighLatitudeSetting =
  | 'auto'
  | 'middleOfTheNight'
  | 'seventhOfTheNight'
  | 'twilightAngle';
export type PickOrder = 'sequential' | 'random';
export type DisplayMode = 'card' | 'notification';
