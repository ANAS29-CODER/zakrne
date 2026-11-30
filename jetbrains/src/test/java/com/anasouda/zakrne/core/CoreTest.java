package com.anasouda.zakrne.core;

import org.junit.Test;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.HashSet;
import java.util.Set;
import java.util.function.Function;

import static org.junit.Assert.*;

public class CoreTest {
    private static final ZoneId GAZA = ZoneId.of("Asia/Gaza");

    private static String hm(java.time.Instant t, ZoneId z) {
        return t.atZone(z).toLocalTime().toString();
    }

    /** نفس النتائج التي أعطتها مكتبة adhan في نسخة VS Code (±1 دقيقة). */
    @Test
    public void prayerTimesMatchAdhanWithinAMinute() {
        PrayerTimes t = PrayerTimes.calculate(31.78, 35.22, LocalDate.of(2026, 11, 28),
                CalculationMethod.MUSLIM_WORLD_LEAGUE, PrayerTimes.Madhab.SHAFI,
                PrayerTimes.HighLatitudeRule.MIDDLE_OF_THE_NIGHT, null);
        assertEquals("11:28", hm(t.dhuhr, GAZA));
        assertEquals("17:56", hm(t.isha, GAZA));
        assertTrue(Math.abs(Duration.between(ZonedDateTime.of(2026, 11, 28, 14, 15, 0, 0, GAZA).toInstant(), t.asr).toMinutes()) <= 1);
        assertTrue(Math.abs(Duration.between(ZonedDateTime.of(2026, 11, 28, 16, 34, 0, 0, GAZA).toInstant(), t.maghrib).toMinutes()) <= 1);
    }

    @Test
    public void ummAlQuraIshaIs90MinutesAfterMaghrib() {
        PrayerTimes t = PrayerTimes.calculate(21.42, 39.83, LocalDate.of(2026, 11, 28),
                CalculationMethod.UMM_AL_QURA, PrayerTimes.Madhab.SHAFI,
                PrayerTimes.HighLatitudeRule.MIDDLE_OF_THE_NIGHT, null);
        assertEquals(90, Duration.between(t.maghrib, t.isha).toMinutes());
    }

    @Test
    public void highLatitudeSummerStillProducesTimes() {
        PrayerTimes t = PrayerTimes.calculate(59.91, 10.75, LocalDate.of(2026, 6, 21),
                CalculationMethod.MUSLIM_WORLD_LEAGUE, PrayerTimes.Madhab.SHAFI,
                PrayerTimes.HighLatitudeRule.MIDDLE_OF_THE_NIGHT, null);
        assertTrue(t.fajr.isBefore(t.sunrise));
        assertTrue(t.isha.isAfter(t.maghrib));
    }

    @Test
    public void nextPrayerCrossesMidnight() {
        Function<LocalDate, PrayerTimes> f = d -> PrayerTimes.calculate(31.78, 35.22, d,
                CalculationMethod.MUSLIM_WORLD_LEAGUE, PrayerTimes.Madhab.SHAFI,
                PrayerTimes.HighLatitudeRule.MIDDLE_OF_THE_NIGHT, null);
        assertEquals(Prayer.ASR, Schedule.nextPrayer(ZonedDateTime.of(2026, 11, 28, 13, 0, 0, 0, GAZA).toInstant(), GAZA, f).prayer());
        assertEquals(Prayer.FAJR, Schedule.nextPrayer(ZonedDateTime.of(2026, 11, 28, 22, 0, 0, 0, GAZA).toInstant(), GAZA, f).prayer());
    }

    @Test
    public void pickerDoesNotRepeatWithinARound() {
        Azkar.Picker p = new Azkar.Picker(Azkar.SEED, true);
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < Azkar.SEED.size(); i++) seen.add(p.next());
        assertEquals(Azkar.SEED.size(), seen.size());
    }

    @Test
    public void quietHoursAcrossMidnight() {
        assertTrue(Schedule.isQuiet(LocalTime.of(23, 30), "23:00", "06:00"));
        assertTrue(Schedule.isQuiet(LocalTime.of(5, 59), "23:00", "06:00"));
        assertFalse(Schedule.isQuiet(LocalTime.of(12, 0), "23:00", "06:00"));
        assertNull(Schedule.parseClock("7:00"));
    }

    @Test
    public void geoValidationAndRounding() {
        Geo.Location l = Geo.validate(31.5234, 34.4567, "ps", "Gaza", false);
        assertEquals(31.52, l.latitude(), 1e-9);
        assertEquals("PS", l.countryCode());
        assertThrows(IllegalArgumentException.class, () -> Geo.validate(0.0, 0.0, null, null, null));
        assertThrows(IllegalArgumentException.class, () -> Geo.validate(91.0, 0.0, null, null, null));
        assertArrayEquals(new double[] {21.42, 39.83}, Geo.parseCoordinates("21.42, 39.83"), 1e-9);
        assertNull(Geo.parseCoordinates("91, 0"));
    }

    @Test
    public void formatsRemainingTime() {
        assertEquals("1:12 س", Schedule.formatRemaining(Duration.ofMinutes(72)));
        assertEquals("5 د", Schedule.formatRemaining(Duration.ofMinutes(5)));
    }

    @Test
    public void chimeHasExpectedLength() {
        assertEquals((int) (Chime.SAMPLE_RATE * 1.8) * 2, Chime.pcm().length);
    }
}
