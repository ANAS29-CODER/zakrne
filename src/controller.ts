import * as vscode from 'vscode';
import { AdhkarPicker } from './core/adhkarPicker';
import type { Dhikr } from './core/catalog';
import { calculatePrayerTimes } from './core/prayerCalculator';
import { DEFAULT_METHOD, methodForCountry } from './core/prayerMethods';
import { isNearPrayer, isQuietTime, Repeater } from './core/reminder';
import { memoizeByDay, PrayerScheduler, systemClock } from './core/scheduler';
import { normalizeSettings, type AzkarSettings } from './core/settings';
import { sendSystemNotification } from './core/systemNotifier';
import {
  PRAYER_LABELS,
  PRAYERS,
  TIME_ORDER,
  type GeoPoint,
  type PrayerEvent,
  type PrayerTimesMap,
} from './core/types';
import { AudioService } from './services/audioService';
import { ContentService } from './services/contentService';
import { LocationService } from './services/locationService';
import { CardPresenter } from './ui/card';
import { dhikrCard } from './ui/cardHtml';
import { StatusBarView } from './ui/statusBar';

const MIN_REMINDER_MS = 5 * 60_000;

export class Controller implements vscode.Disposable {
  private settings: AzkarSettings;
  private picker = new AdhkarPicker([], 'random');
  private point: GeoPoint | undefined;
  private countryCode: string | undefined;
  private lastPrayerMs: number | undefined;
  private next: PrayerEvent | undefined;
  private reloadToken = 0;

  private readonly scheduler: PrayerScheduler;
  private readonly repeater: Repeater;
  private readonly prayerNag: Repeater;
  private nagCount = 0;
  private prayerPending = false;
  private readonly card = new CardPresenter();
  private readonly statusBar = new StatusBarView();

  constructor(
    private readonly location: LocationService,
    private readonly content: ContentService,
    private readonly audio: AudioService,
    private readonly output: vscode.OutputChannel,
  ) {
    this.settings = this.readSettings();
    this.scheduler = new PrayerScheduler(
      () => {
        throw new Error('no location');
      },
      {
        onPrayer: (event) => void this.onPrayer(event),
        onUpdate: (next) => {
          this.next = next;
          this.statusBar.update(next, systemClock.now());
        },
        onError: (error) => this.log('scheduler', error),
      },
    );
    this.repeater = new Repeater(() => this.onReminderTick(), systemClock, (e) => this.log('reminder', e));
    this.prayerNag = new Repeater(() => this.onNagTick(), systemClock, (e) => this.log('prayer-nag', e));
  }

  private readSettings(): AzkarSettings {
    const config = vscode.workspace.getConfiguration('azkar');
    return normalizeSettings((key) => config.get(key));
  }

  private log(scope: string, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    this.output.appendLine(`[${scope}] ${message}`);
  }

  async start(): Promise<void> {
    await this.reload();
  }

  /** يعيد بناء كل شيء من الإعدادات الحالية. آمن عند الاستدعاء المتكرر. */
  async reload(): Promise<void> {
    const token = ++this.reloadToken;
    this.settings = this.readSettings();
    const s = this.settings;

    this.statusBar.setEnabled(s.statusBar.enabled && s.prayer.enabled);
    this.scheduler.stop();
    this.repeater.stop();
    this.endNag();

    if (s.reminder.enabled) {
      const items = await this.content.buildCollection(s);
      if (token !== this.reloadToken) return;
      this.picker = new AdhkarPicker(items, s.reminder.order);
      this.repeater.start(Math.max(s.reminder.intervalMinutes * 60_000, MIN_REMINDER_MS));
    }

    if (s.prayer.enabled) {
      await this.resolveLocation();
      if (token !== this.reloadToken) return;
      this.applyPrayerSource();
    }
  }

  private async resolveLocation(): Promise<void> {
    const loc = this.settings.location;
    if (loc.mode === 'manual' && loc.latitude !== undefined && loc.longitude !== undefined) {
      this.point = { latitude: loc.latitude, longitude: loc.longitude };
      this.countryCode = this.location.cached()?.countryCode;
      return;
    }
    const cached = this.location.cached();
    if (cached) {
      this.point = cached;
      this.countryCode = cached.countryCode;
    } else {
      this.point = undefined;
    }
  }

  /** عند الإقلاع لا نسأل المستخدم؛ نكتفي بما هو مخزّن، والتحديد يتم بأمر صريح. */
  private applyPrayerSource(): void {
    const point = this.point;
    if (!point) {
      this.next = undefined;
      this.statusBar.update(undefined, systemClock.now());
      return;
    }
    const s = this.settings.prayer;
    const method = s.method === 'auto' ? methodForCountry(this.countryCode) : s.method;
    const source = memoizeByDay((noon) =>
      calculatePrayerTimes(point, noon, {
        method: method ?? DEFAULT_METHOD,
        madhab: s.madhab,
        highLatitudeRule: s.highLatitudeRule,
        adjustments: s.adjustments,
      }),
    );
    this.scheduler.setSource(source);
    this.scheduler.start();
  }

  async detectLocation(force: boolean): Promise<void> {
    try {
      const result = await this.location.detect(force);
      if (!result) return;
      if (result.viaProxy) {
        void vscode.window.showWarningMessage(
          'يبدو أنك تستخدم VPN أو وسيطاً، فقد لا يمثل الموقع مكانك الفعلي. يمكنك إدخاله يدوياً.',
        );
      }
      await this.reload();
      void vscode.window.showInformationMessage(
        `تم تحديد الموقع${result.city ? `: ${result.city}` : ''}`,
      );
    } catch (error) {
      this.log('location', error);
      void vscode.window.showErrorMessage('تعذّر تحديد الموقع. جرّب الإدخال اليدوي من قائمة الأوامر.');
    }
  }

  private async onPrayer(event: PrayerEvent, forceSystemNotice = false): Promise<void> {
    this.lastPrayerMs = event.at.getTime();
    const s = this.settings;
    if (!s.adhan.enabled || !s.adhan.prayers.includes(event.prayer)) return;
    this.endNag();
    this.prayerPending = true;
    this.nagCount = 0;
    this.activePrayer = PRAYER_LABELS[event.prayer];
    this.showPrayer(false, forceSystemNotice);
    if (s.adhan.playSound) await this.safely(() => this.audio.playAdhan(s.adhan.soundFile));
    if (this.prayerPending && s.adhan.repeatMinutes > 0) {
      this.prayerNag.start(s.adhan.repeatMinutes * 60_000);
    }
  }

  private activePrayer = '';

  private showPrayer(isRepeat: boolean, forceSystemNotice = false): void {
    const label = this.activePrayer;
    this.systemNotice(
      isRepeat ? `تذكير: حان وقت صلاة ${label}` : `حان وقت صلاة ${label}`,
      'افتح VS Code واضغط «تم» لإيقاف التنبيه',
      'prayer',
      forceSystemNotice,
    );
    const done = (): void => this.endNag();
    if (this.settings.display.prayerMode === 'notification') {
      void vscode.window
        .showInformationMessage(`حان وقت صلاة ${label}`, 'تم')
        .then((choice: string | undefined) => {
          if (choice === 'تم') done();
        });
    } else {
      this.card.show(
        {
          kind: 'prayer',
          title: isRepeat ? 'تذكير: حان وقت الصلاة' : 'حان الآن وقت الصلاة',
          body: label,
          action: 'تم',
        },
        this.settings.display.cardSeconds,
        done,
      );
    }
  }

  /** يتكرر التنبيه (بطاقة ونغمة هادئة) حتى «تم» أو بلوغ الحد الأقصى. */
  private async onNagTick(): Promise<void> {
    if (!this.prayerPending) return this.endNag();
    this.nagCount += 1;
    if (this.nagCount > this.settings.adhan.maxRepeats) return this.endNag();
    this.showPrayer(true);
    if (this.settings.adhan.playSound) await this.safely(() => this.audio.playChime());
  }

  private endNag(): void {
    this.prayerPending = false;
    this.prayerNag.stop();
    this.audio.stop();
  }

  private async onReminderTick(): Promise<void> {
    const s = this.settings.reminder;
    const now = systemClock.now();
    if (isQuietTime(new Date(now), s.quietStart, s.quietEnd)) return;
    if (this.prayerPending) return;
    if (isNearPrayer(now, this.next, this.lastPrayerMs)) return;
    await this.showDhikr();
  }

  async showDhikr(): Promise<void> {
    const dhikr = this.picker.next() ?? (await this.fallbackDhikr());
    if (!dhikr) return;
    const card = dhikrCard(dhikr);
    this.present(card, dhikr.text);
    this.systemNotice('ذكر', dhikr.text, 'dhikr', false);
    if (this.settings.reminder.playSound) await this.safely(() => this.audio.playDhikr(dhikr));
  }

  private async fallbackDhikr(): Promise<Dhikr | undefined> {
    const items = await this.content.buildCollection(this.settings);
    this.picker = new AdhkarPicker(items, this.settings.reminder.order);
    return this.picker.next();
  }

  private present(card: ReturnType<typeof dhikrCard>, plainText: string): void {
    if (this.settings.display.mode === 'notification') {
      // إشعارات VS Code العادية لا تُغلق برمجياً؛ إشعار «التقدّم» يختفي عند انتهاء الوعد.
      const ms = this.settings.display.notificationSeconds * 1000;
      void vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: plainText, cancellable: false },
        () => new Promise<void>((resolve) => setTimeout(resolve, ms)),
      );
    } else {
      this.card.show(card, this.settings.display.cardSeconds);
    }
  }

  /** إشعار نظام التشغيل: فقط عندما تكون نافذة VS Code غير نشطة (إلا للتجربة). */
  private systemNotice(title: string, body: string, kind: 'prayer' | 'dhikr', force: boolean): void {
    const mode = this.settings.display.systemNotification;
    if (mode === 'off' || (kind === 'dhikr' && mode !== 'all')) return;
    if (!force && vscode.window.state.focused) {
      this.output.appendLine(`[notify] ${kind}: نافذة VS Code نشطة، فلا حاجة لإشعار النظام`);
      return;
    }
    this.output.appendLine(`[notify] ${kind}: إرسال إشعار النظام`);
    void sendSystemNotification(title, body, {
      seconds: kind === 'prayer' ? 60 : this.settings.display.cardSeconds,
      onError: (reason) => this.output.appendLine(`[notify] تعذّر إرسال إشعار النظام: ${reason}`),
    });
  }

  private async safely(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      this.log('audio', error);
    }
  }

  /** يعرض ذكراً بعد 10 ثوانٍ بالمسار المعتاد، لتجربة الإشعار وأنت خارج VS Code. */
  testDhikrLater(): void {
    void vscode.window.showInformationMessage('سيظهر ذكر بعد 10 ثوانٍ. انتقل الآن إلى المتصفح أو أي برنامج آخر.');
    const timer = setTimeout(() => void this.showDhikr(), 10_000);
    timer.unref?.();
  }

  async testAdhan(): Promise<void> {
    await this.onPrayer({ prayer: 'dhuhr', at: new Date() }, true);
  }

  stopSound(): void {
    this.audio.stop();
  }

  showTimes(): void {
    const point = this.point;
    if (!point) {
      void vscode.window
        .showInformationMessage('لم يُحدَّد الموقع بعد.', 'تحديد تلقائي', 'إدخال يدوي')
        .then((choice: string | undefined) => {
          if (choice === 'تحديد تلقائي') void vscode.commands.executeCommand('azkar.detectLocation');
          if (choice === 'إدخال يدوي') void vscode.commands.executeCommand('azkar.setManualLocation');
        });
      return;
    }
    const s = this.settings.prayer;
    const method = s.method === 'auto' ? methodForCountry(this.countryCode) : s.method;
    const times: PrayerTimesMap = calculatePrayerTimes(point, new Date(), {
      method: method ?? DEFAULT_METHOD,
      madhab: s.madhab,
      highLatitudeRule: s.highLatitudeRule,
      adjustments: s.adjustments,
    });
    const lines = TIME_ORDER.map(
      (key) =>
        `${PRAYER_LABELS[key]}: ${times[key].toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' })}`,
    );
    void vscode.window.showInformationMessage(lines.join(' | '));
  }

  get prayerNames(): readonly string[] {
    return PRAYERS;
  }

  dispose(): void {
    this.scheduler.stop();
    this.repeater.stop();
    this.prayerNag.stop();
    this.card.dispose();
    this.statusBar.dispose();
    this.audio.dispose();
  }
}
