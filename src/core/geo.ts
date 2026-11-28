import { fetchJson, type FetchPolicy } from './net';
import { isRecord } from './catalog';

/**
 * خدمة تحديد الموقع التقريبي من الـ IP. تُستدعى فقط بعد موافقة المستخدم،
 * والنتيجة تُخزَّن محلياً فلا تتكرر الطلبات.
 * تحقّق من المسار عند التحديث: https://freeipapi.com/docs/api-reference/get-ip-info
 */
export const GEO_ENDPOINT = 'https://free.freeipapi.com/api/v1/json/';
export const GEO_HOSTS: readonly string[] = ['free.freeipapi.com'];

export interface GeoResult {
  readonly latitude: number;
  readonly longitude: number;
  readonly countryCode?: string;
  readonly city?: string;
  /** الخدمة تشير إلى أن العنوان وسيط/VPN، فالموقع قد لا يمثل موقعك الحقيقي. */
  readonly viaProxy: boolean;
}

/** نقرّب إلى منزلتين عشريتين (~1 كم): كافٍ للمواقيت ويحمي الخصوصية. */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function parseGeoResponse(json: unknown): GeoResult {
  if (!isRecord(json)) throw new Error('استجابة الموقع غير صالحة');
  const { latitude, longitude, countryCode, cityName, isProxy } = json;

  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    throw new Error('إحداثيات الموقع غير صالحة');
  }
  // (0, 0) تعني غالباً "موقع غير معروف" لا خليج غينيا.
  if (latitude === 0 && longitude === 0) throw new Error('تعذّر تحديد الموقع');

  const code =
    typeof countryCode === 'string' && /^[A-Za-z]{2}$/.test(countryCode.trim())
      ? countryCode.trim().toUpperCase()
      : undefined;
  const city =
    typeof cityName === 'string' && cityName.trim() ? cityName.trim().slice(0, 80) : undefined;

  return {
    latitude: round2(latitude),
    longitude: round2(longitude),
    ...(code ? { countryCode: code } : {}),
    ...(city ? { city } : {}),
    viaProxy: isProxy === true,
  };
}

export async function detectLocation(overrides: Partial<FetchPolicy> = {}): Promise<GeoResult> {
  const json = await fetchJson(
    GEO_ENDPOINT,
    { allowedHosts: GEO_HOSTS, timeoutMs: 8_000, ...overrides },
    20_000,
  );
  return parseGeoResponse(json);
}
