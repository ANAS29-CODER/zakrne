package com.anasouda.zakrne.core;

import java.util.Locale;

/** التحقق من نتيجة خدمة تحديد الموقع، والتقريب لمنزلتين (~1 كم) حمايةً للخصوصية. */
public final class Geo {
    private Geo() {}

    public record Location(double latitude, double longitude, String countryCode, String city, boolean viaProxy) {}

    public static Location validate(Double lat, Double lng, String country, String city, Boolean proxy) {
        if (lat == null || lng == null || lat.isNaN() || lng.isNaN() || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
            throw new IllegalArgumentException("إحداثيات الموقع غير صالحة");
        }
        if (lat == 0 && lng == 0) throw new IllegalArgumentException("تعذّر تحديد الموقع");
        String cc = country != null && country.trim().matches("[A-Za-z]{2}") ? country.trim().toUpperCase(Locale.ROOT) : "";
        String c = city == null ? "" : city.trim();
        if (c.length() > 80) c = c.substring(0, 80);
        return new Location(round2(lat), round2(lng), cc, c, Boolean.TRUE.equals(proxy));
    }

    public static double round2(double v) {
        return Math.round(v * 100) / 100.0;
    }

    /** "21.42, 39.83" أو "21.42 39.83"، وإلا null. */
    public static double[] parseCoordinates(String s) {
        if (s == null) return null;
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("^\\s*(-?\\d+(?:\\.\\d+)?)\\s*[,،\\s]\\s*(-?\\d+(?:\\.\\d+)?)\\s*$").matcher(s);
        if (!m.matches()) return null;
        double a = Double.parseDouble(m.group(1)), b = Double.parseDouble(m.group(2));
        if (Math.abs(a) > 90 || Math.abs(b) > 180) return null;
        return new double[] {a, b};
    }
}
