package com.anasouda.zakrne;

import com.intellij.ide.AppLifecycleListener;
import org.jetbrains.annotations.NotNull;

import java.util.List;

/** يبدأ الخدمة عند فتح بيئة التطوير. */
public final class ZakrneAppListener implements AppLifecycleListener {
    @Override
    public void appFrameCreated(@NotNull List<String> commandLineArgs) {
        ZakrneService.getInstance();
    }
}
