package com.anasouda.zakrne.core;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.EnumMap;
import java.util.Map;

/**
 * حساب مواقيت الصلاة محلياً بدون إنترنت، بالخوارزمية الفلكية المعتمدة
 * (نفس منهج مكتبة adhan): موقع الشمس، ثم زوايا الفجر والعشاء، وظل العصر.
 */
public final class PrayerTimes {
    public enum Madhab { SHAFI, HANAFI }
    public enum HighLatitudeRule { MIDDLE_OF_THE_NIGHT, SEVENTH_OF_THE_NIGHT, TWILIGHT_ANGLE }

    public final Instant fajr, sunrise, dhuhr, asr, maghrib, isha;

    private PrayerTimes(Instant[] t) {
        fajr = t[0]; sunrise = t[1]; dhuhr = t[2]; asr = t[3]; maghrib = t[4]; isha = t[5];
    }

    public Instant get(Prayer p) {
        switch (p) {
            case FAJR: return fajr;
            case DHUHR: return dhuhr;
            case ASR: return asr;
            case MAGHRIB: return maghrib;
            default: return isha;
        }
    }

    public Map<Prayer, Instant> asMap() {
        Map<Prayer, Instant> m = new EnumMap<>(Prayer.class);
        for (Prayer p : Prayer.values()) m.put(p, get(p));
        return m;
    }

    /**
     * @param date التاريخ المحلي (اليوم في منطقة المستخدم)
     * @param userAdjustments تعديلات المستخدم بالدقائق: فجر، ظهر، عصر، مغرب، عشاء
     */
    public static PrayerTimes calculate(double lat, double lng, LocalDate date, CalculationMethod method,
                                        Madhab madhab, HighLatitudeRule rule, int[] userAdjustments) {
        if (Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new IllegalArgumentException("invalid coordinates");
        double jd = julian(date.getYear(), date.getMonthValue(), date.getDayOfMonth()) - lng / (15.0 * 24.0);

        // أوقات بالساعات (UTC) مع تكرار واحد لتحسين الدقة، كما في المراجع المعتمدة.
        double fajr = 5, sunrise = 6, dhuhr = 12, asr = 13, sunset = 18, isha = 18;
        for (int i = 0; i < 2; i++) {
            fajr = sunAngleTime(jd, fajr / 24, method.fajrAngle, lat, true);
            sunrise = sunAngleTime(jd, sunrise / 24, 0.833, lat, true);
            dhuhr = midDay(jd, dhuhr / 24);
            asr = asrTime(jd, asr / 24, madhab == Madhab.HANAFI ? 2 : 1, lat);
            sunset = sunAngleTime(jd, sunset / 24, 0.833, lat, false);
            isha = method.ishaInterval > 0 ? isha : sunAngleTime(jd, isha / 24, method.ishaAngle, lat, false);
        }
        double shift = -lng / 15.0;
        fajr += shift; sunrise += shift; dhuhr += shift; asr += shift; sunset += shift; isha += shift;

        double maghrib = sunset;
        if (method.maghribAngle > 0) {
            double m = sunAngleTime(jd, 18.0 / 24, method.maghribAngle, lat, false) + shift;
            if (!Double.isNaN(m)) maghrib = m;
        }
        if (method.ishaInterval > 0) isha = maghrib + method.ishaInterval / 60.0;

        // حماية خطوط العرض العالية: لا يسبق الفجر ولا يتأخر العشاء عن حدّ آمن من الليل.
        double night = 24 - (sunset - sunrise);
        double fajrPortion = portion(rule, method.fajrAngle);
        double ishaPortion = method.ishaInterval > 0 ? 0 : portion(rule, method.ishaAngle);
        double safeFajr = sunrise - night * fajrPortion;
        if (Double.isNaN(fajr) || fajr < safeFajr) fajr = safeFajr;
        if (method.ishaInterval == 0) {
            double safeIsha = sunset + night * ishaPortion;
            if (Double.isNaN(isha) || isha > safeIsha) isha = safeIsha;
        }
        if (Double.isNaN(sunrise) || Double.isNaN(sunset)) throw new IllegalStateException("no sunrise/sunset at this location");

        int[] ma = method.methodAdjustments;
        int[] ua = userAdjustments == null ? new int[5] : userAdjustments;
        double[] hours = {fajr, sunrise, dhuhr, asr, maghrib, isha};
        int[] user = {ua[0], 0, ua[1], ua[2], ua[3], ua[4]};
        Instant base = date.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant[] out = new Instant[6];
        for (int i = 0; i < 6; i++) {
            long seconds = Math.round(hours[i] * 3600) + (ma[i] + user[i]) * 60L;
            out[i] = roundToMinute(base.plusSeconds(seconds));
        }
        return new PrayerTimes(out);
    }

    private static double portion(HighLatitudeRule rule, double angle) {
        switch (rule) {
            case SEVENTH_OF_THE_NIGHT: return 1.0 / 7;
            case TWILIGHT_ANGLE: return angle / 60.0;
            default: return 0.5;
        }
    }

    /** تقريب لأقرب دقيقة (30 ثانية فأكثر تُقرَّب للأعلى). */
    static Instant roundToMinute(Instant t) {
        long s = t.getEpochSecond();
        long r = Math.floorMod(s, 60);
        return Instant.ofEpochSecond(r >= 30 ? s - r + 60 : s - r);
    }

    // ---------- رياضيات الشمس ----------
    private static double julian(int y, int m, int d) {
        if (m <= 2) { y -= 1; m += 12; }
        double a = Math.floor(y / 100.0);
        double b = 2 - a + Math.floor(a / 4.0);
        return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
    }

    /** {الميل، معادلة الزمن} لجزء من اليوم. */
    private static double[] sunPosition(double jd) {
        double d = jd - 2451545.0;
        double g = fixAngle(357.529 + 0.98560028 * d);
        double q = fixAngle(280.459 + 0.98564736 * d);
        double l = fixAngle(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g));
        double e = 23.439 - 0.00000036 * d;
        double ra = darctan2(dcos(e) * dsin(l), dcos(l)) / 15.0;
        double eqt = q / 15.0 - fixHour(ra);
        double decl = darcsin(dsin(e) * dsin(l));
        return new double[] {decl, eqt};
    }

    private static double midDay(double jd, double t) {
        double eqt = sunPosition(jd + t)[1];
        return fixHour(12 - eqt);
    }

    private static double sunAngleTime(double jd, double t, double angle, double lat, boolean beforeNoon) {
        double decl = sunPosition(jd + t)[0];
        double noon = midDay(jd, t);
        double cos = (-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat));
        if (cos < -1 || cos > 1) return Double.NaN;
        double h = darccos(cos) / 15.0;
        return noon + (beforeNoon ? -h : h);
    }

    private static double asrTime(double jd, double t, int factor, double lat) {
        double decl = sunPosition(jd + t)[0];
        double angle = -darccot(factor + dtan(Math.abs(lat - decl)));
        return sunAngleTime(jd, t, angle, lat, false);
    }

    private static double dsin(double d) { return Math.sin(Math.toRadians(d)); }
    private static double dcos(double d) { return Math.cos(Math.toRadians(d)); }
    private static double dtan(double d) { return Math.tan(Math.toRadians(d)); }
    private static double darcsin(double x) { return Math.toDegrees(Math.asin(x)); }
    private static double darccos(double x) { return Math.toDegrees(Math.acos(x)); }
    private static double darctan2(double y, double x) { return Math.toDegrees(Math.atan2(y, x)); }
    private static double darccot(double x) { return Math.toDegrees(Math.atan(1 / x)); }
    private static double fixAngle(double a) { a = a - 360 * Math.floor(a / 360); return a < 0 ? a + 360 : a; }
    private static double fixHour(double a) { a = a - 24 * Math.floor(a / 24); return a < 0 ? a + 24 : a; }
}
