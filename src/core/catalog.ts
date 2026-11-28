export interface Dhikr {
  readonly id: string;
  readonly text: string;
  readonly repeat?: number;
  /** رابط HTTPS لتسجيل صوتي (يُحمَّل عند الحاجة ويُخزَّن). */
  readonly audioUrl?: string;
  /** مسار ملف صوتي محلي يحدده المستخدم. */
  readonly audioFile?: string;
  readonly source: string;
}

export const MAX_TEXT_LENGTH = 2000;
export const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a'] as const;

export class CatalogError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CatalogError';
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** ينظّف نصاً قادماً من مصدر خارجي: يزيل وسوم HTML والمحارف التحكمية ويحدّ الطول. */
export function cleanText(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT_LENGTH);
}

export function toHttps(url: string): string {
  return url.replace(/^http:\/\//i, 'https://');
}

export function hasAllowedAudioExtension(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function firstArray(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  if (isRecord(json)) {
    for (const value of Object.values(json)) {
      if (Array.isArray(value)) return value;
    }
  }
  throw new CatalogError('تنسيق البيانات غير متوقع');
}

function positiveInt(value: unknown, max: number): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max
    ? value
    : undefined;
}

export interface HisnChapterMeta {
  readonly id: number;
  readonly title: string;
}

/** فهرس أبواب حصن المسلم: husn_ar.json. */
export function parseHisnIndex(json: unknown): HisnChapterMeta[] {
  const seen = new Set<number>();
  const chapters: HisnChapterMeta[] = [];
  for (const row of firstArray(json)) {
    if (!isRecord(row)) continue;
    const id = positiveInt(row['ID'], 100_000);
    const title = typeof row['TITLE'] === 'string' ? cleanText(row['TITLE']) : '';
    if (id === undefined || !title || seen.has(id)) continue;
    seen.add(id);
    chapters.push({ id, title });
  }
  if (chapters.length === 0) throw new CatalogError('فهرس أبواب حصن المسلم فارغ أو غير صالح');
  return chapters.sort((a, b) => a.id - b.id);
}

/** باب واحد من حصن المسلم: {ID}.json. */
export function parseHisnChapter(json: unknown, chapterId: number): Dhikr[] {
  const items: Dhikr[] = [];
  for (const row of firstArray(json)) {
    if (!isRecord(row)) continue;
    const id = positiveInt(row['ID'], 1_000_000);
    const text = typeof row['ARABIC_TEXT'] === 'string' ? cleanText(row['ARABIC_TEXT']) : '';
    if (id === undefined || !text) continue;
    const repeat = positiveInt(row['REPEAT'], 1000);
    const audio = typeof row['AUDIO'] === 'string' ? toHttps(row['AUDIO'].trim()) : '';
    items.push({
      id: `hisn-${chapterId}-${id}`,
      text,
      ...(repeat !== undefined ? { repeat } : {}),
      ...(audio ? { audioUrl: audio } : {}),
      source: 'حصن المسلم',
    });
  }
  if (items.length === 0) throw new CatalogError(`الباب ${chapterId} فارغ أو غير صالح`);
  return items;
}

/** أذكار المستخدم من الإعدادات. العناصر غير الصالحة تُتجاهل بصمت. */
export function parseCustomAdhkar(raw: unknown): Dhikr[] {
  if (!Array.isArray(raw)) return [];
  const items: Dhikr[] = [];
  raw.forEach((row: unknown, index) => {
    if (!isRecord(row) || typeof row['text'] !== 'string') return;
    const text = cleanText(row['text']);
    if (!text) return;
    const repeat = positiveInt(row['repeat'], 1000);
    const audioFile =
      typeof row['audioFile'] === 'string' && row['audioFile'].trim()
        ? row['audioFile'].trim()
        : undefined;
    items.push({
      id: `custom-${index + 1}`,
      text,
      ...(repeat !== undefined ? { repeat } : {}),
      ...(audioFile ? { audioFile } : {}),
      source: 'أذكاري',
    });
  });
  return items;
}
