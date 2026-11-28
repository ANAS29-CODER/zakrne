import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from 'adhan';
import type { MethodName } from './prayerMethods';
import type {
  Adjustments,
  GeoPoint,
  HighLatitudeSetting,
  MadhabSetting,
  PrayerTimesMap,
} from './types';

export interface CalculationOptions {
  readonly method: MethodName;
  readonly madhab: MadhabSetting;
  readonly highLatitudeRule: HighLatitudeSetting;
  readonly adjustments: Adjustments;
}

export class PrayerCalculationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PrayerCalculationError';
  }
}

function resolveHighLatitudeRule(setting: HighLatitudeSetting, coordinates: Coordinates) {
  switch (setting) {
    case 'middleOfTheNight':
      return HighLatitudeRule.MiddleOfTheNight;
    case 'seventhOfTheNight':
      return HighLatitudeRule.SeventhOfTheNight;
    case 'twilightAngle':
      return HighLatitudeRule.TwilightAngle;
    case 'auto':
      return HighLatitudeRule.recommended(coordinates);
  }
}

/**
 * يحسب مواقيت يوم معيّن محلياً (بدون إنترنت) عبر مكتبة adhan.
 * @param day تاريخ اليوم؛ تُستخدم السنة والشهر واليوم فقط (ميلادي).
 */
export function calculatePrayerTimes(
  point: GeoPoint,
  day: Date,
  options: CalculationOptions,
): PrayerTimesMap {
  const coordinates = new Coordinates(point.latitude, point.longitude);
  const params = CalculationMethod[options.method]();
  params.madhab = options.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule = resolveHighLatitudeRule(options.highLatitudeRule, coordinates);
  params.adjustments = {
    ...params.adjustments,
    fajr: options.adjustments.fajr,
    dhuhr: options.adjustments.dhuhr,
    asr: options.adjustments.asr,
    maghrib: options.adjustments.maghrib,
    isha: options.adjustments.isha,
  };

  const times = new PrayerTimes(coordinates, day, params);
  const result: PrayerTimesMap = {
    fajr: times.fajr,
    sunrise: times.sunrise,
    dhuhr: times.dhuhr,
    asr: times.asr,
    maghrib: times.maghrib,
    isha: times.isha,
  };

  for (const [name, value] of Object.entries(result)) {
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
      throw new PrayerCalculationError(`تعذّر حساب وقت ${name} لهذا الموقع`);
    }
  }
  return result;
}
