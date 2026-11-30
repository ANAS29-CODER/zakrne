package com.anasouda.zakrne.core;

/** الصلوات الخمس بأسمائها العربية. */
public enum Prayer {
    FAJR("الفجر"),
    DHUHR("الظهر"),
    ASR("العصر"),
    MAGHRIB("المغرب"),
    ISHA("العشاء");

    public final String label;

    Prayer(String label) {
        this.label = label;
    }
}
