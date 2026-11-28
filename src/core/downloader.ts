import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { AUDIO_EXTENSIONS } from './catalog';
import {
  assertAllowedUrl,
  fetchWithPolicy,
  NetworkPolicyError,
  readLimited,
  type FetchPolicy,
} from './net';

export const DEFAULT_MAX_AUDIO_BYTES = 10 * 1024 * 1024;

/** يتحقق من أول بايتات الملف حتى لا نحفظ صفحة HTML أو ملفاً مزيفاً بامتداد صوتي. */
export function looksLikeAudio(data: Uint8Array, ext: string): boolean {
  const ascii = (offset: number, text: string): boolean =>
    [...text].every((char, i) => data[offset + i] === char.charCodeAt(0));
  switch (ext) {
    case '.mp3':
      return ascii(0, 'ID3') || (data[0] === 0xff && ((data[1] ?? 0) & 0xe0) === 0xe0);
    case '.wav':
      return ascii(0, 'RIFF') && ascii(8, 'WAVE');
    case '.ogg':
      return ascii(0, 'OggS');
    case '.m4a':
      return ascii(4, 'ftyp');
    default:
      return false;
  }
}

function isAcceptableContentType(type: string): boolean {
  return (
    type.startsWith('audio/') ||
    type === 'application/octet-stream' ||
    type === 'binary/octet-stream' ||
    type === 'video/mpeg' ||
    type === 'application/ogg'
  );
}

async function isNonEmptyFile(file: string): Promise<boolean> {
  try {
    const stat = await fs.stat(file);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}

export interface DownloadOptions {
  readonly url: string;
  readonly dir: string;
  readonly policy: FetchPolicy;
  readonly maxBytes?: number;
}

/**
 * ينزّل ملفاً صوتياً إلى مجلد التخزين ويعيد مساره. الاسم مشتق من هاش الرابط
 * (لا يُستخدم أي اسم قادم من الخادم)، والكتابة ذرية، والتنزيل مُخزَّن (idempotent).
 */
export async function downloadAudio(options: DownloadOptions): Promise<string> {
  const url = assertAllowedUrl(options.url, options.policy.allowedHosts);
  const ext = path.extname(url.pathname).toLowerCase();
  if (!(AUDIO_EXTENSIONS as readonly string[]).includes(ext)) {
    throw new NetworkPolicyError('نوع الملف الصوتي غير مدعوم');
  }

  const name = createHash('sha256').update(url.toString()).digest('hex').slice(0, 24) + ext;
  const target = path.join(options.dir, name);
  if (await isNonEmptyFile(target)) return target;

  await fs.mkdir(options.dir, { recursive: true });
  const response = await fetchWithPolicy(url.toString(), options.policy);
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`HTTP ${response.status}`);
  }
  const type = (response.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (type && !isAcceptableContentType(type)) {
    await response.body?.cancel().catch(() => undefined);
    throw new NetworkPolicyError(`نوع المحتوى غير متوقع: ${type}`);
  }

  const data = await readLimited(response, options.maxBytes ?? DEFAULT_MAX_AUDIO_BYTES);
  if (!looksLikeAudio(data, ext)) {
    throw new NetworkPolicyError('الملف المُنزَّل ليس ملفاً صوتياً صالحاً');
  }

  const temp = `${target}.${process.pid}.${Date.now()}.part`;
  try {
    await fs.writeFile(temp, data, { mode: 0o600 });
    await fs.rename(temp, target);
  } catch (error) {
    await fs.rm(temp, { force: true });
    throw error;
  }
  return target;
}
