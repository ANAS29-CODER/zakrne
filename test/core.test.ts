import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { buildPlayCommand } from '../src/core/audioPlayer';
import { generateChimeWav } from '../src/core/chime';
import { looksLikeAudio } from '../src/core/downloader';
import { parseGeoResponse } from '../src/core/geo';
import { assertAllowedUrl, fetchWithPolicy, readLimited } from '../src/core/net';
import { normalizeSettings } from '../src/core/settings';
import { escapeHtml } from '../src/ui/cardHtml';

test('assertAllowedUrl يرفض غير HTTPS والنطاقات الخارجية والمنافذ', () => {
  const hosts = ['a.example'];
  assert.doesNotThrow(() => assertAllowedUrl('https://a.example/x.mp3', hosts));
  assert.throws(() => assertAllowedUrl('http://a.example/x', hosts));
  assert.throws(() => assertAllowedUrl('https://evil.example/x', hosts));
  assert.throws(() => assertAllowedUrl('https://a.example:8443/x', hosts));
  assert.throws(() => assertAllowedUrl('https://u:p@a.example/x', hosts));
});

test('fetchWithPolicy يفحص كل تحويلة', async () => {
  const fetchFn = (async (u: URL) =>
    u.hostname === 'a.example'
      ? new Response(null, { status: 302, headers: { location: 'https://evil.example/' } })
      : new Response('ok')) as unknown as typeof fetch;
  await assert.rejects(
    fetchWithPolicy('https://a.example/', { allowedHosts: ['a.example'], timeoutMs: 1000, fetchFn }),
  );
});

test('readLimited يوقف القراءة عند تجاوز الحد', async () => {
  await assert.rejects(readLimited(new Response('x'.repeat(100)), 10));
  assert.equal((await readLimited(new Response('abc'), 10)).toString(), 'abc');
});

test('looksLikeAudio يميّز الصيغ ويرفض HTML', () => {
  assert.ok(looksLikeAudio(Buffer.from('ID3\x03....'), '.mp3'));
  assert.ok(looksLikeAudio(generateChimeWav(), '.wav'));
  assert.ok(!looksLikeAudio(Buffer.from('<!DOCTYPE html>'), '.mp3'));
});

test('generateChimeWav ترويسة صحيحة', () => {
  const wav = generateChimeWav();
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.readUInt32LE(40), wav.length - 44);
});

test('parseGeoResponse', () => {
  const r = parseGeoResponse({ latitude: 31.5234, longitude: 34.4567, countryCode: 'ps', cityName: 'Gaza', isProxy: false });
  assert.deepEqual([r.latitude, r.longitude, r.countryCode], [31.52, 34.46, 'PS']);
  assert.throws(() => parseGeoResponse({ latitude: 0, longitude: 0 }));
  assert.throws(() => parseGeoResponse({ latitude: 91, longitude: 0 }));
  assert.throws(() => parseGeoResponse(null));
});

test('buildPlayCommand', () => {
  const win = buildPlayCommand('win32', 'C:\\a b\\x.mp3', () => true);
  assert.equal(win?.env?.['AZKAR_AUDIO_FILE'], 'C:\\a b\\x.mp3');
  assert.ok(!win?.args.join(' ').includes('x.mp3'));
  assert.equal(buildPlayCommand('darwin', '/a.mp3', () => false)?.command, 'afplay');
  assert.equal(buildPlayCommand('linux', '/a.mp3', (b) => b === 'ffplay')?.command, 'ffplay');
  assert.equal(buildPlayCommand('linux', '/a.mp3', () => false), undefined);
});

test('normalizeSettings يتحمل القيم الخاطئة', () => {
  const s = normalizeSettings((k) =>
    ({ 'reminder.intervalMinutes': 1, 'display.cardSeconds': 9999, 'prayer.method': 'bogus', 'location.latitude': 200, 'reminder.quietStart': '25:00' })[k],
  );
  assert.equal(s.reminder.intervalMinutes, 5);
  assert.equal(s.display.cardSeconds, 120);
  assert.equal(s.prayer.method, 'auto');
  assert.equal(s.location.latitude, undefined);
  assert.equal(s.reminder.quietStart, '');
  assert.equal(s.adhan.prayers.length, 5);
});

test('escapeHtml', () => {
  assert.equal(escapeHtml(`<script>"'&`), '&lt;script&gt;&quot;&#39;&amp;');
});

import { renderCardHtml } from '../src/ui/cardHtml';

test('بطاقة الصلاة فيها زر تم وسكربت بـ nonce، وبطاقة الذكر بلا سكربت', () => {
  const prayer = renderCardHtml({ kind: 'prayer', title: 't', body: 'العصر', action: 'تم' }, 20, 'N0NCE', 'csp:');
  assert.ok(prayer.includes('id="done"'));
  assert.ok(prayer.includes('<script nonce="N0NCE">'));
  assert.ok(!prayer.includes('class="bar"'));
  const dhikr = renderCardHtml({ kind: 'dhikr', title: 't', body: 'x' }, 20, 'N0NCE', 'csp:');
  assert.ok(!dhikr.includes('<script'));
  assert.ok(dhikr.includes('class="bar"'));
});

test('إعدادات تكرار تنبيه الصلاة: افتراضات وحدود', () => {
  const d = normalizeSettings(() => undefined);
  assert.equal(d.adhan.repeatMinutes, 5);
  assert.equal(d.adhan.maxRepeats, 6);
  assert.equal(d.reminder.intervalMinutes, 15);
  const c = normalizeSettings((k) => ({ 'adhan.repeatMinutes': 999, 'adhan.maxRepeats': 0 })[k]);
  assert.equal(c.adhan.repeatMinutes, 60);
  assert.equal(c.adhan.maxRepeats, 1);
  assert.equal(normalizeSettings((k) => ({ 'adhan.repeatMinutes': 0 })[k]).adhan.repeatMinutes, 0);
});

import { buildNotifyCommand, sanitizeNotificationText, sendSystemNotification } from '../src/core/systemNotifier';
import { EventEmitter } from 'node:events';

test('إشعار النظام: أوامر الأنظمة الثلاثة والنص لا يدخل في نص الأمر', () => {
  const evil = `"; Remove-Item C:\\ -Recurse; $(rm -rf /) --urgency=critical`;
  const win = buildNotifyCommand('win32', 'ت', evil, () => true, 20)!;
  assert.equal(win.command, 'powershell.exe');
  assert.ok(win.args.includes('-EncodedCommand'));
  assert.ok(!win.args.join(' ').includes('Remove-Item'));
  assert.ok(win.env?.['AZKAR_BODY']?.includes('Remove-Item')); // النص في البيئة فقط
  assert.equal(win.env?.['AZKAR_SECONDS'], '20');
  const script = Buffer.from(win.args[win.args.length - 1]!, 'base64').toString('utf16le');
  assert.ok(script.includes('class ZakrnePopup'));
  assert.ok(script.includes('$env:AZKAR_BODY'));
  assert.ok(!script.includes('Remove-Item'));

  const mac = buildNotifyCommand('darwin', 'عنوان', evil, () => true)!;
  assert.equal(mac.command, 'osascript');
  assert.equal(mac.args[0], '-e');
  assert.ok(!(mac.args[1] ?? '').includes('Remove-Item')); // السكربت ثابت
  assert.equal(mac.args[2], 'عنوان');

  const linux = buildNotifyCommand('linux', '--help', 'x', (b) => b === 'notify-send')!;
  assert.equal(linux.command, 'notify-send');
  assert.ok(linux.args.indexOf('--') < linux.args.indexOf('--help'));
  assert.equal(buildNotifyCommand('linux', 'a', 'b', () => false), undefined);
  assert.equal(buildNotifyCommand('linux', '', '  ', () => true), undefined);
});

test('sanitizeNotificationText', () => {
  assert.equal(sanitizeNotificationText('a\n\u0000b   c', 50), 'a b c');
  assert.equal(sanitizeNotificationText('x'.repeat(300), 10).length, 10);
});

test('sendSystemNotification لا يرمي ويعيد نتيجة صحيحة', async () => {
  const fake = (code: number | 'error') => (() => {
    const e = new EventEmitter() as EventEmitter & { kill(): void };
    e.kill = () => undefined;
    setImmediate(() => (code === 'error' ? e.emit('error', new Error('ENOENT')) : e.emit('exit', code)));
    return e;
  }) as unknown as typeof import('node:child_process').spawn;
  const base = { platform: 'linux' as const, isAvailable: () => true };
  assert.equal(await sendSystemNotification('a', 'b', { ...base, spawn: fake(0) }), true);
  assert.equal(await sendSystemNotification('a', 'b', { ...base, spawn: fake(1) }), false);
  assert.equal(await sendSystemNotification('a', 'b', { ...base, spawn: fake('error') }), false);
  const throwing = (() => { throw new Error('boom'); }) as unknown as typeof import('node:child_process').spawn;
  assert.equal(await sendSystemNotification('a', 'b', { ...base, spawn: throwing }), false);
});

test('systemNotification إعداد افتراضي', () => {
  assert.equal(normalizeSettings(() => undefined).display.systemNotification, 'all');
  assert.equal(normalizeSettings((k) => ({ 'display.systemNotification': 'bad' })[k]).display.systemNotification, 'all');
});

test('العرض الافتراضي: الأذكار إشعار عائم، والصلاة بطاقة', () => {
  const d = normalizeSettings(() => undefined);
  assert.equal(d.display.mode, 'notification');
  assert.equal(d.display.prayerMode, 'card');
  assert.equal(d.display.notificationSeconds, 7);
});
