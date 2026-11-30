package com.anasouda.zakrne.actions;

import com.anasouda.zakrne.ZakrneService;
import com.anasouda.zakrne.ZakrneSettings;
import com.anasouda.zakrne.core.Geo;
import com.intellij.openapi.actionSystem.ActionUpdateThread;
import com.intellij.openapi.actionSystem.AnAction;
import com.intellij.openapi.actionSystem.AnActionEvent;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.ui.InputValidator;
import com.intellij.openapi.ui.Messages;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

/** إدخال خط العرض وخط الطول يدوياً، مثل: 21.42, 39.83 */
public final class ManualLocationAction extends AnAction {
    @Override
    public @NotNull ActionUpdateThread getActionUpdateThread() {
        return ActionUpdateThread.BGT;
    }

    @Override
    public void actionPerformed(@NotNull AnActionEvent e) {
        run(e.getProject());
    }

    public static void run(@Nullable Project project) {
        String input = Messages.showInputDialog(project,
                "أدخل خط العرض وخط الطول مفصولين بفاصلة، مثال: 21.42, 39.83", "الموقع اليدوي", null, "",
                new InputValidator() {
                    @Override
                    public boolean checkInput(String s) {
                        return Geo.parseCoordinates(s) != null;
                    }

                    @Override
                    public boolean canClose(String s) {
                        return checkInput(s);
                    }
                });
        double[] c = Geo.parseCoordinates(input);
        if (c == null) return;
        ZakrneSettings.Data s = ZakrneSettings.get();
        s.latitude = String.valueOf(c[0]);
        s.longitude = String.valueOf(c[1]);
        ZakrneService.getInstance().reload();
    }
}
