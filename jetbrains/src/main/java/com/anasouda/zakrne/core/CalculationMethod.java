package com.anasouda.zakrne.core;

import java.util.Locale;

/**
 * طرق حساب المواقيت المعتمدة، بنفس قيم مكتبة adhan المستخدمة في نسخة VS Code.
 * ishaInterval بالدقائق بعد المغرب (0 = تُحسب بالزاوية).
 */
public enum CalculationMethod {
    MUSLIM_WORLD_LEAGUE("رابطة العالم الإسلامي", 18, 17, 0, 0, new int[] {0, 0, 1, 0, 0, 0}),
    EGYPTIAN("الهيئة المصرية العامة للمساحة", 19.5, 17.5, 0, 0, new int[] {0, 0, 1, 0, 0, 0}),
    KARACHI("جامعة العلوم الإسلامية، كراتشي", 18, 18, 0, 0, new int[] {0, 0, 1, 0, 0, 0}),
    UMM_AL_QURA("أم القرى، مكة المكرمة", 18.5, 0, 90, 0, new int[] {0, 0, 0, 0, 0, 0}),
    DUBAI("دبي", 18.2, 18.2, 0, 0, new int[] {0, -3, 3, 3, 3, 0}),
    QATAR("قطر", 18, 0, 90, 0, new int[] {0, 0, 0, 0, 0, 0}),
    KUWAIT("الكويت", 18, 17.5, 0, 0, new int[] {0, 0, 0, 0, 0, 0}),
    NORTH_AMERICA("أمريكا الشمالية (ISNA)", 15, 15, 0, 0, new int[] {0, 0, 1, 0, 0, 0}),
    SINGAPORE("سنغافورة", 20, 18, 0, 0, new int[] {0, 0, 1, 0, 0, 0}),
    TURKEY("رئاسة الشؤون الدينية، تركيا", 18, 17, 0, 0, new int[] {0, -7, 5, 4, 7, 0}),
    TEHRAN("معهد الجيوفيزياء، طهران", 17.7, 14, 0, 4.5, new int[] {0, 0, 0, 0, 0, 0});

    public final String label;
    public final double fajrAngle;
    public final double ishaAngle;
    public final int ishaInterval;
    public final double maghribAngle;
    /** تعديلات الطريقة بالدقائق: فجر، شروق، ظهر، عصر، مغرب، عشاء. */
    final int[] methodAdjustments;

    CalculationMethod(String label, double fajr, double isha, int ishaInterval, double maghribAngle, int[] adj) {
        this.label = label;
        this.fajrAngle = fajr;
        this.ishaAngle = isha;
        this.ishaInterval = ishaInterval;
        this.maghribAngle = maghribAngle;
        this.methodAdjustments = adj;
    }

    /** الطريقة الشائعة في كل بلد (رمز ISO من حرفين)، وإلا رابطة العالم الإسلامي. */
    public static CalculationMethod forCountry(String countryCode) {
        if (countryCode == null) return MUSLIM_WORLD_LEAGUE;
        switch (countryCode.trim().toUpperCase(Locale.ROOT)) {
            case "SA": return UMM_AL_QURA;
            case "AE": return DUBAI;
            case "QA": return QATAR;
            case "KW": return KUWAIT;
            case "EG": return EGYPTIAN;
            case "TR": return TURKEY;
            case "IR": return TEHRAN;
            case "PK": case "IN": case "BD": case "AF": return KARACHI;
            case "US": case "CA": return NORTH_AMERICA;
            case "SG": case "ID": case "MY": return SINGAPORE;
            default: return MUSLIM_WORLD_LEAGUE;
        }
    }
}
