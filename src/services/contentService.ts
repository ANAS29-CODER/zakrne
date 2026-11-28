import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  parseHisnChapter,
  parseHisnIndex,
  type Dhikr,
  type HisnChapterMeta,
} from '../core/catalog';
import { fetchJson, type FetchPolicy } from '../core/net';
import { SEED_ADHKAR } from '../core/seed';
import type { AzkarSettings } from '../core/settings';

/**
 * مصدر الأذكار: واجهة hisnmuslim.com (حصن المسلم). تحقّق من المسارات عند التحديث.
 */
export const HISN_BASE = 'https://www.hisnmuslim.com/api/ar';
export const HISN_HOSTS: readonly string[] = ['www.hisnmuslim.com', 'hisnmuslim.com'];

const CACHE_MAX_AGE_MS = 30 * 24 * 3_600_000;

export class ContentService {
  private readonly policy: FetchPolicy = { allowedHosts: HISN_HOSTS, timeoutMs: 10_000 };

  constructor(private readonly cacheDir: string) {}

  private async readCache(name: string): Promise<unknown | undefined> {
    try {
      const file = path.join(this.cacheDir, name);
      const stat = await fs.stat(file);
      if (Date.now() - stat.mtimeMs > CACHE_MAX_AGE_MS) return undefined;
      return JSON.parse(await fs.readFile(file, 'utf8')) as unknown;
    } catch {
      return undefined;
    }
  }

  private async writeCache(name: string, json: unknown): Promise<void> {
    await fs.mkdir(this.cacheDir, { recursive: true });
    const file = path.join(this.cacheDir, name);
    const temp = `${file}.${process.pid}.part`;
    await fs.writeFile(temp, JSON.stringify(json), { mode: 0o600 });
    await fs.rename(temp, file);
  }

  private async cachedJson(name: string, url: string): Promise<unknown> {
    const cached = await this.readCache(name);
    if (cached !== undefined) return cached;
    const json = await fetchJson(url, this.policy);
    await this.writeCache(name, json);
    return json;
  }

  async listChapters(): Promise<HisnChapterMeta[]> {
    return parseHisnIndex(await this.cachedJson('husn_ar.json', `${HISN_BASE}/husn_ar.json`));
  }

  async loadChapter(id: number): Promise<Dhikr[]> {
    const json = await this.cachedJson(`chapter-${id}.json`, `${HISN_BASE}/${id}.json`);
    return parseHisnChapter(json, id);
  }

  /** يجمع الأذكار حسب الإعدادات. فشل باب لا يوقف البقية. */
  async buildCollection(settings: AzkarSettings): Promise<Dhikr[]> {
    const items: Dhikr[] = [];
    if (settings.content.includeSeed) items.push(...SEED_ADHKAR);
    for (const id of settings.content.hisnChapters) {
      try {
        items.push(...(await this.loadChapter(id)));
      } catch {
        // الإنترنت غير متاح أو الباب غير موجود: نكمل بالباقي.
      }
    }
    items.push(...settings.content.custom);
    return items.length > 0 ? items : [...SEED_ADHKAR];
  }
}
