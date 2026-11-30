package com.anasouda.zakrne.ui;

import com.anasouda.zakrne.ZakrneService;
import com.anasouda.zakrne.core.Schedule;
import com.intellij.openapi.actionSystem.ActionManager;
import com.intellij.openapi.actionSystem.AnAction;
import com.intellij.openapi.actionSystem.ActionPlaces;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.ui.popup.JBPopupFactory;
import com.intellij.openapi.wm.StatusBar;
import com.intellij.openapi.wm.StatusBarWidget;
import com.intellij.openapi.wm.StatusBarWidgetFactory;
import com.intellij.util.Consumer;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import javax.swing.Timer;
import java.awt.event.MouseEvent;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/** «◷ العصر بعد 1:12 س» في شريط الحالة؛ النقر يعرض قائمة أوامر ذكرني. */
public final class ZakrneStatusBarWidgetFactory implements StatusBarWidgetFactory {
    public static final String ID = "ZakrneStatus";

    @Override
    public @NotNull String getId() {
        return ID;
    }

    @Override
    public @NotNull String getDisplayName() {
        return "ذكرني - مواقيت الصلاة";
    }

    @Override
    public @NotNull StatusBarWidget createWidget(@NotNull Project project) {
        ZakrneService.getInstance(); // يضمن بدء الخدمة حتى لو ثُبّتت الإضافة دون إعادة تشغيل
        return new Widget();
    }

    static final class Widget implements StatusBarWidget, StatusBarWidget.TextPresentation {
        private StatusBar statusBar;
        private Timer timer;

        @Override
        public @NotNull String ID() {
            return ID;
        }

        @Override
        public @Nullable WidgetPresentation getPresentation() {
            return this;
        }

        @Override
        public void install(@NotNull StatusBar statusBar) {
            this.statusBar = statusBar;
            timer = new Timer(30_000, e -> statusBar.updateWidget(ID));
            timer.start();
        }

        @Override
        public void dispose() {
            if (timer != null) timer.stop();
            statusBar = null;
        }

        @Override
        public @NotNull String getText() {
            Schedule.PrayerEvent next = ZakrneService.getInstance().getNextPrayer();
            if (next == null) return "◷ ذكرني";
            return "◷ " + next.prayer().label + " بعد " + Schedule.formatRemaining(Duration.between(Instant.now(), next.at()));
        }

        @Override
        public float getAlignment() {
            return 0f;
        }

        @Override
        public @Nullable String getTooltipText() {
            Schedule.PrayerEvent next = ZakrneService.getInstance().getNextPrayer();
            if (next == null) return "ذكرني: حدّد موقعك لعرض مواقيت الصلاة";
            return next.prayer().label + " — " + DateTimeFormatter.ofPattern("HH:mm").format(next.at().atZone(ZoneId.systemDefault()));
        }

        @Override
        public @Nullable Consumer<MouseEvent> getClickConsumer() {
            return event -> {
                AnAction group = ActionManager.getInstance().getAction("Zakrne.Menu");
                if (!(group instanceof com.intellij.openapi.actionSystem.ActionGroup g)) return;
                JBPopupFactory.getInstance()
                        .createActionGroupPopup("ذكرني", g,
                                com.intellij.openapi.actionSystem.DataContext.EMPTY_CONTEXT,
                                JBPopupFactory.ActionSelectionAid.SPEEDSEARCH, true, ActionPlaces.STATUS_BAR_PLACE)
                        .showInScreenCoordinates(event.getComponent(), event.getLocationOnScreen());
            };
        }
    }
}
