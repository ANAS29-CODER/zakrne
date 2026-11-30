package com.anasouda.zakrne.actions;

import com.anasouda.zakrne.ZakrneService;
import com.anasouda.zakrne.ZakrneSettings;
import com.anasouda.zakrne.core.Geo;
import com.anasouda.zakrne.platform.LocationLookup;
import com.intellij.openapi.actionSystem.ActionUpdateThread;
import com.intellij.openapi.actionSystem.AnAction;
import com.intellij.openapi.actionSystem.AnActionEvent;
import com.intellij.openapi.application.ApplicationManager;
import com.intellij.openapi.application.ModalityState;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.ui.Messages;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

/** تحديد الموقع التقريبي من IP بعد موافقة صريحة، مرة واحدة، ويُخزَّن محلياً. */
public final class DetectLocationAction extends AnAction {
    @Override
    public @NotNull ActionUpdateThread getActionUpdateThread() {
        return ActionUpdateThread.BGT;
    }

    @Override
    public void actionPerformed(@NotNull AnActionEvent e) {
        run(e.getProject());
    }

    public static void run(@Nullable Project project) {
        ZakrneSettings.Data s = ZakrneSettings.get();
        if (!s.locationConsent) {
            int r = Messages.showYesNoDialog(project,
                    "لحساب مواقيت الصلاة سنحدد موقعك التقريبي من عنوان IP عبر خدمة freeipapi.com مرة واحدة فقط، ويُخزَّن الناتج على جهازك. يمكنك بدلاً من ذلك إدخال الموقع يدوياً.",
                    "ذكرني", "موافق", "إدخال يدوي", null);
            if (r != Messages.YES) {
                ManualLocationAction.run(project);
                return;
            }
            s.locationConsent = true;
        }
        ApplicationManager.getApplication().executeOnPooledThread(() -> {
            String message;
            boolean ok = false;
            try {
                Geo.Location loc = LocationLookup.detect();
                s.latitude = String.valueOf(loc.latitude());
                s.longitude = String.valueOf(loc.longitude());
                s.countryCode = loc.countryCode();
                s.city = loc.city();
                ZakrneService.getInstance().reload();
                ok = true;
                message = "تم تحديد الموقع" + (loc.city().isEmpty() ? "" : ": " + loc.city())
                        + (loc.viaProxy() ? "\nيبدو أنك تستخدم VPN، فقد لا يمثل الموقع مكانك الفعلي. يمكنك إدخاله يدوياً." : "");
            } catch (Exception ex) {
                message = "تعذّر تحديد الموقع. جرّب الإدخال اليدوي.";
            }
            String m = message;
            boolean success = ok;
            ApplicationManager.getApplication().invokeLater(() -> {
                if (success) Messages.showInfoMessage(project, m, "ذكرني");
                else Messages.showErrorDialog(project, m, "ذكرني");
            }, ModalityState.any());
        });
    }
}
