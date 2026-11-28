/** أسماء طرق الحساب كما في مكتبة adhan (بدون Other). */
export const METHOD_NAMES = [
  'MuslimWorldLeague',
  'Egyptian',
  'Karachi',
  'UmmAlQura',
  'Dubai',
  'MoonsightingCommittee',
  'NorthAmerica',
  'Kuwait',
  'Qatar',
  'Singapore',
  'Tehran',
  'Turkey',
] as const;

export type MethodName = (typeof METHOD_NAMES)[number];

export const METHOD_CHOICES = ['auto', ...METHOD_NAMES] as const;

export const DEFAULT_METHOD: MethodName = 'MuslimWorldLeague';

/**
 * الطريقة الأشهر المعتمدة في كل دولة.
 * هذا اختيار افتراضي تقريبي فقط؛ تختلف الجهات المحلية أحياناً،
 * ويستطيع المستخدم تغيير الطريقة أو ضبط التعديل بالدقائق.
 */
const COUNTRY_METHODS: Readonly<Record<string, MethodName>> = {
  SA: 'UmmAlQura',
  AE: 'Dubai',
  QA: 'Qatar',
  KW: 'Kuwait',
  EG: 'Egyptian',
  TR: 'Turkey',
  IR: 'Tehran',
  PK: 'Karachi',
  IN: 'Karachi',
  BD: 'Karachi',
  AF: 'Karachi',
  US: 'NorthAmerica',
  CA: 'NorthAmerica',
  SG: 'Singapore',
  ID: 'Singapore',
};

export function methodForCountry(countryCode: string | undefined): MethodName {
  if (!countryCode) return DEFAULT_METHOD;
  return COUNTRY_METHODS[countryCode.trim().toUpperCase()] ?? DEFAULT_METHOD;
}

export function isMethodName(value: unknown): value is MethodName {
  return typeof value === 'string' && (METHOD_NAMES as readonly string[]).includes(value);
}
