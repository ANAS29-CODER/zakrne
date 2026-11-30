package com.anasouda.zakrne;

import com.intellij.openapi.application.ApplicationManager;
import com.intellij.openapi.components.PersistentStateComponent;
import com.intellij.openapi.components.Service;
import com.intellij.openapi.components.State;
import com.intellij.openapi.components.Storage;
import org.jetbrains.annotations.NotNull;

/** إعدادات ذكرني، محفوظة على مستوى التطبيق (لكل المشاريع). */
@Service(Service.Level.APP)
@State(name = "ZakrneSettings", storages = @Storage("zakrne.xml"))
public final class ZakrneSettings implements PersistentStateComponent<ZakrneSettings.Data> {

    public static final class Data {
        // الأذكار
        public boolean remindersEnabled = true;
        public int intervalMinutes = 15;
        public boolean randomOrder = true;
        public boolean dhikrSound = true;
        public int notificationSeconds = 7;
        public String quietStart = "";
        public String quietEnd = "";
        public boolean includeSeed = true;
        public String customAzkar = "";
        // الصلاة
        public boolean prayerEnabled = true;
        public String method = "AUTO";
        public boolean hanafi = false;
        public boolean adhanSound = true;
        public String adhanFile = "";
        public int repeatMinutes = 5;
        public int maxRepeats = 6;
        // خارج بيئة التطوير: OFF / PRAYER / ALL
        public String outsidePopup = "ALL";
        public int popupSeconds = 20;
        // الموقع
        public String latitude = "";
        public String longitude = "";
        public String countryCode = "";
        public String city = "";
        public boolean locationConsent = false;
    }

    private Data data = new Data();

    public static ZakrneSettings getInstance() {
        return ApplicationManager.getApplication().getService(ZakrneSettings.class);
    }

    public static Data get() {
        return getInstance().getState();
    }

    @Override
    public @NotNull Data getState() {
        return data;
    }

    @Override
    public void loadState(@NotNull Data state) {
        this.data = state;
    }

    static int clamp(int v, int min, int max) {
        return Math.max(min, Math.min(max, v));
    }

    public static Double parseCoord(String s, double limit) {
        try {
            double v = Double.parseDouble(s.trim());
            return Double.isFinite(v) && Math.abs(v) <= limit ? v : null;
        } catch (RuntimeException e) {
            return null;
        }
    }
}
