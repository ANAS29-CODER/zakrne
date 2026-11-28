import { Buffer } from 'node:buffer';

export class NetworkPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkPolicyError';
  }
}

/** كل طلب شبكة في الإضافة يمر عبر هذه السياسة. */
export interface FetchPolicy {
  /** أسماء النطاقات المسموحة حرفياً. HTTPS فقط وبدون منفذ مخصص. */
  readonly allowedHosts: readonly string[];
  readonly timeoutMs: number;
  readonly maxRedirects?: number;
  readonly userAgent?: string;
  /** للاختبارات. */
  readonly fetchFn?: typeof fetch;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export function assertAllowedUrl(raw: string, allowedHosts: readonly string[]): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new NetworkPolicyError('رابط غير صالح');
  }
  if (url.protocol !== 'https:') throw new NetworkPolicyError('يُسمح بروابط HTTPS فقط');
  if (url.username || url.password) throw new NetworkPolicyError('روابط بيانات الدخول غير مسموحة');
  if (url.port && url.port !== '443') throw new NetworkPolicyError('المنفذ غير مسموح');
  if (!allowedHosts.includes(url.hostname.toLowerCase())) {
    throw new NetworkPolicyError(`النطاق غير مسموح: ${url.hostname}`);
  }
  return url;
}

/**
 * طلب GET مع: قائمة نطاقات مسموحة، مهلة كلية، وتتبّع يدوي للتحويلات
 * (كل تحويلة تُفحص من جديد حتى لا يُستخدم تحويل للخروج من القائمة).
 */
export async function fetchWithPolicy(rawUrl: string, policy: FetchPolicy): Promise<Response> {
  const fetchFn = policy.fetchFn ?? fetch;
  const maxRedirects = policy.maxRedirects ?? 3;
  let current = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const url = assertAllowedUrl(current, policy.allowedHosts);
    const response = await fetchFn(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(policy.timeoutMs),
      headers: { 'User-Agent': policy.userAgent ?? 'zakrne-vscode' },
    });

    if (!REDIRECT_STATUSES.has(response.status)) return response;

    const location = response.headers.get('location');
    await response.body?.cancel().catch(() => undefined);
    if (!location) throw new NetworkPolicyError('تحويل بدون وجهة');
    current = new URL(location, url).toString();
  }
  throw new NetworkPolicyError('عدد التحويلات أكبر من المسموح');
}

/** يقرأ الجسم مع حد أقصى للحجم (يوقف القراءة عند التجاوز). */
export async function readLimited(response: Response, maxBytes: number): Promise<Buffer> {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new NetworkPolicyError('حجم الملف أكبر من الحد المسموح');
  }
  if (!response.body) return Buffer.alloc(0);

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new NetworkPolicyError('حجم الملف أكبر من الحد المسموح');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, total);
}

export async function fetchJson(
  url: string,
  policy: FetchPolicy,
  maxBytes = 2_000_000,
): Promise<unknown> {
  const response = await fetchWithPolicy(url, policy);
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`HTTP ${response.status}`);
  }
  const text = (await readLimited(response, maxBytes)).toString('utf8').replace(/^﻿/, '');
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error('استجابة غير صالحة (JSON)');
  }
}
