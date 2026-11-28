import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { AdhkarPicker } from '../src/core/adhkarPicker';
import { parseCustomAdhkar, parseHisnChapter, parseHisnIndex } from '../src/core/catalog';
import { isQuietTime, parseHHMM } from '../src/core/reminder';
import { methodForCountry } from '../src/core/prayerMethods';
import { SEED_ADHKAR } from '../src/core/seed';
import { findNextPrayer } from '../src/core/scheduler';
import type { PrayerTimesMap } from '../src/core/types';
import { parseCoordinates } from '../src/core/coordinates';

test('quiet hours عبر منتصف الليل', () => {
  assert.ok(isQuietTime(new Date(2026, 0, 1, 23, 30), '23:00', '06:00'));
  assert.ok(isQuietTime(new Date(2026, 0, 1, 5, 59), '23:00', '06:00'));
  assert.ok(!isQuietTime(new Date(2026, 0, 1, 12, 0), '23:00', '06:00'));
  assert.equal(parseHHMM('7:00'), undefined);
});

test('shuffle bag لا يكرر قبل اكتمال الجولة', () => {
  const items = SEED_ADHKAR;
  const picker = new AdhkarPicker(items, 'random');
  const ids = Array.from({ length: items.length }, () => picker.next()?.id);
  assert.equal(new Set(ids).size, items.length);
});

test('catalog parsing', () => {
  assert.deepEqual(parseHisnIndex([{ ID: 1, TITLE: 'باب' }]), [{ id: 1, title: 'باب' }]);
  assert.equal(parseHisnChapter([{ ID: 2, ARABIC_TEXT: 'نص', REPEAT: 3, AUDIO: 'http://x/y.mp3' }], 1)[0]?.audioUrl, 'https://x/y.mp3');
  assert.deepEqual(parseCustomAdhkar([{ text: '' }, 5, { text: 'ذكر' }]).map((d) => d.text), ['ذكر']);
});

test('methodForCountry', () => {
  assert.equal(methodForCountry('SA'), 'UmmAlQura');
  assert.equal(methodForCountry(undefined), 'MuslimWorldLeague');
});

test('parseCoordinates', () => {
  assert.deepEqual(parseCoordinates('21.42, 39.83'), { latitude: 21.42, longitude: 39.83 });
  assert.equal(parseCoordinates('91, 0'), undefined);
});

test('findNextPrayer', () => {
  const day = (d: Date): PrayerTimesMap => {
    const at = (h: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h);
    return { fajr: at(5), sunrise: at(6), dhuhr: at(12), asr: at(15), maghrib: at(18), isha: at(20) };
  };
  const now = new Date(2026, 5, 1, 13).getTime();
  assert.equal(findNextPrayer(now, day)?.prayer, 'asr');
  assert.equal(findNextPrayer(new Date(2026, 5, 1, 22).getTime(), day)?.prayer, 'fajr');
});
