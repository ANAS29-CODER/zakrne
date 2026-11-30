package com.anasouda.zakrne.core;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.function.Function;

/** منطق التوقيت: الصلاة القادمة، ساعات الهدوء، وتجنّب الذكر قرب الأذان. */
public final class Schedule {
    private Schedule() {}

    public record PrayerEvent(Prayer prayer, Instant at) {}

    /** أقرب صلاة بعد now (يبحث في الأمس واليوم والغد لتغطية منتصف الليل). */
    public static PrayerEvent nextPrayer(Instant now, ZoneId zone, Function<LocalDate, PrayerTimes> times) {
        LocalDate today = now.atZone(zone).toLocalDate();
        PrayerEvent best = null;
        for (int d = -1; d <= 1; d++) {
            PrayerTimes t = times.apply(today.plusDays(d));
            for (Prayer p : Prayer.values()) {
                Instant at = t.get(p);
                if (at.isAfter(now) && (best == null || at.isBefore(best.at()))) best = new PrayerEvent(p, at);
            }
        }
        return best;
    }

    /** "HH:MM" بصيغة 24 ساعة، وإلا null. */
    public static LocalTime parseClock(String s) {
        if (s == null || !s.trim().matches("([01]\\d|2[0-3]):[0-5]\\d")) return null;
        return LocalTime.parse(s.trim());
    }

    public static boolean isQuiet(LocalTime now, String start, String end) {
        LocalTime a = parseClock(start), b = parseClock(end);
        if (a == null || b == null || a.equals(b)) return false;
        return a.isBefore(b) ? !now.isBefore(a) && now.isBefore(b) : !now.isBefore(a) || now.isBefore(b);
    }

    /** لا نعرض ذكراً قبل الأذان بـ3 دقائق أو بعده بـ3 دقائق. */
    public static boolean isNearPrayer(Instant now, PrayerEvent next, Instant lastPrayer) {
        Duration window = Duration.ofMinutes(3);
        if (next != null && Duration.between(now, next.at()).compareTo(window) <= 0) return true;
        return lastPrayer != null && Duration.between(lastPrayer, now).compareTo(window) <= 0;
    }

    /** "1:05 س" أو "12 د". */
    public static String formatRemaining(Duration d) {
        long minutes = Math.max(0, (d.toSeconds() + 59) / 60);
        long h = minutes / 60, m = minutes % 60;
        return h == 0 ? m + " د" : h + ":" + (m < 10 ? "0" : "") + m + " س";
    }
}
