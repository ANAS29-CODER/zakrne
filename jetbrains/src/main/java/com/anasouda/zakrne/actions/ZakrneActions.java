package com.anasouda.zakrne.actions;

import com.anasouda.zakrne.ZakrneService;
import com.anasouda.zakrne.core.Prayer;
import com.anasouda.zakrne.core.PrayerTimes;
import com.intellij.openapi.actionSystem.ActionUpdateThread;
import com.intellij.openapi.actionSystem.AnAction;
import com.intellij.openapi.actionSystem.AnActionEvent;
import com.intellij.openapi.options.ShowSettingsUtil;
import com.intellij.openapi.ui.Messages;
import org.jetbrains.annotations.NotNull;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/** أوامر قائمة Tools ← ذكرني. */
public final class ZakrneActions {
    private ZakrneActions() {}

    abstract static class Base extends AnAction {
        @Override
        public @NotNull ActionUpdateThread getActionUpdateThread() {
            return ActionUpdateThread.BGT;
        }
    }

    public static final class ShowDhikr extends Base {
        @Override
        public void actionPerformed(@NotNull AnActionEvent e) {
            ZakrneService.getInstance().showDhikr();
        }
    }

    public static final class TestDhikrLater extends Base {
        @Override
        public void actionPerformed(@NotNull AnActionEvent e) {
            Messages.showInfoMessage(e.getProject(), "سيظهر ذكر بعد 10 ثوانٍ. انتقل الآن إلى المتصفح أو أي برنامج آخر.", "ذكرني");
            ZakrneService.getInstance().showDhikrLater();
        }
    }

    public static final class TestAdhan extends Base {
        @Override
        public void actionPerformed(@NotNull AnActionEvent e) {
            ZakrneService.getInstance().testAdhan();
        }
    }

    public static final class StopSound extends Base {
        @Override
        public void actionPerformed(@NotNull AnActionEvent e) {
            ZakrneService.getInstance().stopSound();
        }
    }

    public static final class OpenSettings extends Base {
        @Override
        public void actionPerformed(@NotNull AnActionEvent e) {
            ShowSettingsUtil.getInstance().showSettingsDialog(e.getProject(), "ذكرني - Zakrne");
        }
    }

    public static final class ShowTimes extends Base {
        @Override
        public void actionPerformed(@NotNull AnActionEvent e) {
            ZakrneService s = ZakrneService.getInstance();
            if (!s.hasLocation()) {
                int r = Messages.showYesNoDialog(e.getProject(), "لم يُحدَّد الموقع بعد.", "ذكرني", "تحديد تلقائي", "إدخال يدوي", null);
                if (r == Messages.YES) DetectLocationAction.run(e.getProject());
                else ManualLocationAction.run(e.getProject());
                return;
            }
            Messages.showInfoMessage(e.getProject(), timesText(s), "مواقيت اليوم — " + s.method().label);
        }
    }

    static String timesText(ZakrneService s) {
        PrayerTimes t = s.timesFor(LocalDate.now());
        ZoneId z = ZoneId.systemDefault();
        DateTimeFormatter f = DateTimeFormatter.ofPattern("HH:mm");
        StringBuilder sb = new StringBuilder();
        for (Prayer p : Prayer.values()) {
            sb.append(p.label).append(": ").append(f.format(t.get(p).atZone(z))).append('\n');
            if (p == Prayer.FAJR) sb.append("الشروق: ").append(f.format(t.sunrise.atZone(z))).append('\n');
        }
        return sb.toString().trim();
    }
}
