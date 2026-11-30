package com.anasouda.zakrne;

import com.anasouda.zakrne.core.Azkar;
import com.anasouda.zakrne.core.CalculationMethod;
import com.anasouda.zakrne.core.Prayer;
import com.anasouda.zakrne.core.PrayerTimes;
import com.anasouda.zakrne.core.Schedule;
import com.anasouda.zakrne.platform.SoundPlayer;
import com.anasouda.zakrne.ui.OutsidePopup;
import com.intellij.notification.Notification;
import com.intellij.notification.NotificationAction;
import com.intellij.notification.NotificationGroupManager;
import com.intellij.notification.NotificationType;
import com.intellij.openapi.Disposable;
import com.intellij.openapi.application.ApplicationManager;
import com.intellij.openapi.application.ModalityState;
import com.intellij.openapi.components.Service;
import com.intellij.openapi.diagnostic.Logger;
import com.intellij.openapi.util.text.StringUtil;
import com.intellij.util.concurrency.AppExecutorUtil;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * قلب الإضافة: مؤقت واحد كل 30 ثانية يدير الأذكار ومواقيت الصلاة وتكرار تنبيهها.
 * خدمة واحدة على مستوى التطبيق، فلا تتكرر التنبيهات مع تعدد نوافذ المشاريع.
 */
@Service(Service.Level.APP)
public final class ZakrneService implements Disposable {
    private static final Logger LOG = Logger.getInstance(ZakrneService.class);
    public static final String GROUP_DHIKR = "Zakrne";
    public static final String GROUP_PRAYER = "Zakrne Prayer";
    private static final Duration GRACE = Duration.ofMinutes(2);

    private final SoundPlayer sound = new SoundPlayer();
    private final ScheduledFuture<?> ticker;
    private final Map<LocalDate, PrayerTimes> cache = new HashMap<>();

    private Azkar.Picker picker;
    private Instant nextDhikrAt;
    private Schedule.PrayerEvent nextPrayer;
    private Instant lastPrayerAt;

    private boolean prayerPending;
    private String pendingLabel = "";
    private Instant nextNagAt;
    private int nagCount;
    private Notification prayerNotification;
    private boolean locationHintShown;

    public static ZakrneService getInstance() {
        return ApplicationManager.getApplication().getService(ZakrneService.class);
    }

    public ZakrneService() {
        reload();
        ticker = AppExecutorUtil.getAppScheduledExecutorService()
                .scheduleWithFixedDelay(this::tickSafely, 10, 30, TimeUnit.SECONDS);
    }

    /** يُستدعى بعد تغيير الإعدادات أو الموقع. */
    public synchronized void reload() {
        ZakrneSettings.Data s = ZakrneSettings.get();
        cache.clear();
        picker = new Azkar.Picker(Azkar.collection(s.includeSeed, s.customAzkar), s.randomOrder);
        nextDhikrAt = Instant.now().plus(Duration.ofMinutes(ZakrneSettings.clamp(s.intervalMinutes, 5, 720)));
        nextPrayer = computeNext(Instant.now());
        endNag();
    }

    // ---------------- المواقيت ----------------

    public synchronized boolean hasLocation() {
        return coords() != null;
    }

    private double[] coords() {
        ZakrneSettings.Data s = ZakrneSettings.get();
        Double lat = ZakrneSettings.parseCoord(s.latitude, 90);
        Double lng = ZakrneSettings.parseCoord(s.longitude, 180);
        return lat == null || lng == null ? null : new double[] {lat, lng};
    }

    public synchronized CalculationMethod method() {
        ZakrneSettings.Data s = ZakrneSettings.get();
        try {
            if (!"AUTO".equals(s.method)) return CalculationMethod.valueOf(s.method);
        } catch (IllegalArgumentException ignored) {
            // قيمة قديمة أو خاطئة: نرجع للتلقائي
        }
        return CalculationMethod.forCountry(s.countryCode);
    }

    public synchronized PrayerTimes timesFor(LocalDate date) {
        double[] c = coords();
        if (c == null) return null;
        return cache.computeIfAbsent(date, d -> PrayerTimes.calculate(c[0], c[1], d, method(),
                ZakrneSettings.get().hanafi ? PrayerTimes.Madhab.HANAFI : PrayerTimes.Madhab.SHAFI,
                PrayerTimes.HighLatitudeRule.MIDDLE_OF_THE_NIGHT, null));
    }

    private Schedule.PrayerEvent computeNext(Instant now) {
        if (!ZakrneSettings.get().prayerEnabled || coords() == null) return null;
        try {
            return Schedule.nextPrayer(now, ZoneId.systemDefault(), this::timesFor);
        } catch (RuntimeException e) {
            LOG.warn("prayer times", e);
            return null;
        }
    }

    public synchronized Schedule.PrayerEvent getNextPrayer() {
        return nextPrayer;
    }

    // ---------------- المؤقت ----------------

    private void tickSafely() {
        try {
            tick();
        } catch (Throwable t) {
            LOG.warn("tick", t);
        }
    }

    private synchronized void tick() {
        ZakrneSettings.Data s = ZakrneSettings.get();
        Instant now = Instant.now();

        if (!locationHintShown && s.prayerEnabled && coords() == null) {
            locationHintShown = true;
            onEdt(this::showLocationHint);
        }

        if (nextPrayer != null && !now.isBefore(nextPrayer.at())) {
            Schedule.PrayerEvent fired = nextPrayer;
            lastPrayerAt = fired.at();
            nextPrayer = computeNext(now.plusSeconds(1));
            // بعد نوم الجهاز طويلاً لا نؤذّن متأخرين.
            if (Duration.between(fired.at(), now).compareTo(GRACE) <= 0) firePrayer(fired.prayer(), false);
        } else if (nextPrayer == null && s.prayerEnabled) {
            nextPrayer = computeNext(now);
        }

        if (prayerPending && nextNagAt != null && !now.isBefore(nextNagAt)) {
            nagCount++;
            if (nagCount > ZakrneSettings.clamp(s.maxRepeats, 1, 30)) {
                endNag();
            } else {
                nextNagAt = now.plus(Duration.ofMinutes(ZakrneSettings.clamp(s.repeatMinutes, 1, 60)));
                onEdt(() -> showPrayer(true));
                playSafely(sound::playChime);
            }
        }

        if (s.remindersEnabled && !now.isBefore(nextDhikrAt)) {
            nextDhikrAt = now.plus(Duration.ofMinutes(ZakrneSettings.clamp(s.intervalMinutes, 5, 720)));
            boolean quiet = Schedule.isQuiet(LocalTime.now(), s.quietStart, s.quietEnd);
            if (!quiet && !prayerPending && !Schedule.isNearPrayer(now, nextPrayer, lastPrayerAt)) showDhikr();
        }
    }

    // ---------------- الذكر ----------------

    public synchronized void showDhikr() {
        String text = picker.next();
        if (text == null) return;
        ZakrneSettings.Data s = ZakrneSettings.get();
        onEdt(() -> {
            Notification n = NotificationGroupManager.getInstance().getNotificationGroup(GROUP_DHIKR)
                    .createNotification("ذكر", StringUtil.escapeXmlEntities(text), NotificationType.INFORMATION);
            n.notify(null);
            AppExecutorUtil.getAppScheduledExecutorService().schedule(
                    () -> onEdt(n::expire), ZakrneSettings.clamp(s.notificationSeconds, 3, 60), TimeUnit.SECONDS);
            if ("ALL".equals(s.outsidePopup) && !ApplicationManager.getApplication().isActive()) {
                OutsidePopup.show("ذكر", text, ZakrneSettings.clamp(s.popupSeconds, 5, 120));
            }
        });
        if (s.dhikrSound) playSafely(sound::playChime);
    }

    /** للتجربة: ذكر بعد 10 ثوانٍ، لتنتقل إلى برنامج آخر وترى النافذة. */
    public void showDhikrLater() {
        AppExecutorUtil.getAppScheduledExecutorService().schedule(this::showDhikr, 10, TimeUnit.SECONDS);
    }

    // ---------------- الصلاة ----------------

    public synchronized void testAdhan() {
        firePrayer(Prayer.DHUHR, true);
    }

    private void firePrayer(Prayer prayer, boolean test) {
        ZakrneSettings.Data s = ZakrneSettings.get();
        endNag();
        prayerPending = true;
        pendingLabel = prayer.label;
        nagCount = 0;
        nextNagAt = s.repeatMinutes > 0 ? Instant.now().plus(Duration.ofMinutes(ZakrneSettings.clamp(s.repeatMinutes, 1, 60))) : null;
        onEdt(() -> showPrayer(false));
        if (s.adhanSound) playSafely(() -> sound.playFileOrChime(s.adhanFile));
    }

    private void showPrayer(boolean repeat) {
        ZakrneSettings.Data s = ZakrneSettings.get();
        String label = pendingLabel;
        if (prayerNotification != null) prayerNotification.expire();
        Notification n = NotificationGroupManager.getInstance().getNotificationGroup(GROUP_PRAYER)
                .createNotification(repeat ? "تذكير: حان وقت الصلاة" : "حان الآن وقت الصلاة",
                        "صلاة " + label, NotificationType.WARNING);
        n.addAction(NotificationAction.createSimpleExpiring("تم", this::done));
        prayerNotification = n;
        n.notify(null);
        if (!"OFF".equals(s.outsidePopup) && !ApplicationManager.getApplication().isActive()) {
            OutsidePopup.show("حان وقت صلاة " + label, "ارجع إلى بيئة التطوير واضغط «تم» لإيقاف التنبيه", 60);
        }
    }

    public synchronized void done() {
        endNag();
    }

    private void endNag() {
        prayerPending = false;
        nextNagAt = null;
        sound.stop();
        Notification n = prayerNotification;
        prayerNotification = null;
        if (n != null) onEdt(n::expire);
    }

    public void stopSound() {
        sound.stop();
    }

    // ---------------- مساعدات ----------------

    private void showLocationHint() {
        Notification n = NotificationGroupManager.getInstance().getNotificationGroup(GROUP_DHIKR)
                .createNotification("ذكرني", "حدّد موقعك لعرض مواقيت الصلاة والأذان.", NotificationType.INFORMATION);
        n.addAction(NotificationAction.createSimpleExpiring("تحديد تلقائي",
                () -> com.anasouda.zakrne.actions.DetectLocationAction.run(null)));
        n.addAction(NotificationAction.createSimpleExpiring("إدخال يدوي",
                () -> com.anasouda.zakrne.actions.ManualLocationAction.run(null)));
        n.notify(null);
    }

    private interface Sound {
        void play() throws Exception;
    }

    private void playSafely(Sound s) {
        AppExecutorUtil.getAppExecutorService().execute(() -> {
            try {
                s.play();
            } catch (Exception e) {
                LOG.info("sound: " + e.getMessage());
            }
        });
    }

    private static void onEdt(Runnable r) {
        ApplicationManager.getApplication().invokeLater(r, ModalityState.any());
    }

    @Override
    public void dispose() {
        ticker.cancel(false);
        sound.stop();
    }
}
