package com.anasouda.zakrne.ui;

import com.anasouda.zakrne.ZakrneService;
import com.anasouda.zakrne.ZakrneSettings;
import com.anasouda.zakrne.core.CalculationMethod;
import com.anasouda.zakrne.core.Schedule;
import com.intellij.openapi.options.Configurable;
import com.intellij.openapi.options.ConfigurationException;
import com.intellij.util.ui.FormBuilder;
import org.jetbrains.annotations.Nls;
import org.jetbrains.annotations.Nullable;

import javax.swing.BorderFactory;
import javax.swing.JButton;
import javax.swing.JCheckBox;
import javax.swing.JComboBox;
import javax.swing.JComponent;
import javax.swing.JFileChooser;
import javax.swing.JLabel;
import javax.swing.JPanel;
import javax.swing.JScrollPane;
import javax.swing.JSpinner;
import javax.swing.JTextArea;
import javax.swing.JTextField;
import javax.swing.SpinnerNumberModel;
import javax.swing.filechooser.FileNameExtensionFilter;
import java.awt.BorderLayout;
import java.awt.ComponentOrientation;

/** Settings ← Tools ← ذكرني */
public final class ZakrneConfigurable implements Configurable {
    private static final String[] POPUP_VALUES = {"OFF", "PRAYER", "ALL"};
    private static final String[] POPUP_LABELS = {"بدون", "للصلاة فقط", "للصلاة والأذكار"};

    private JPanel panel;
    private final JCheckBox reminders = new JCheckBox("تفعيل الأذكار");
    private final JSpinner interval = new JSpinner(new SpinnerNumberModel(15, 5, 720, 5));
    private final JCheckBox random = new JCheckBox("ترتيب عشوائي");
    private final JCheckBox dhikrSound = new JCheckBox("صوت مع الذكر");
    private final JSpinner notificationSeconds = new JSpinner(new SpinnerNumberModel(7, 3, 60, 1));
    private final JTextField quietStart = new JTextField(6);
    private final JTextField quietEnd = new JTextField(6);
    private final JCheckBox includeSeed = new JCheckBox("تضمين الأذكار المختارة");
    private final JTextArea custom = new JTextArea(5, 40);

    private final JCheckBox prayer = new JCheckBox("تفعيل مواقيت الصلاة");
    private final JComboBox<String> method = new JComboBox<>();
    private final JCheckBox hanafi = new JCheckBox("العصر على المذهب الحنفي");
    private final JCheckBox adhanSound = new JCheckBox("صوت عند دخول الوقت");
    private final JTextField adhanFile = new JTextField(30);
    private final JSpinner repeat = new JSpinner(new SpinnerNumberModel(5, 0, 60, 1));
    private final JSpinner maxRepeats = new JSpinner(new SpinnerNumberModel(6, 1, 30, 1));

    private final JComboBox<String> popup = new JComboBox<>(POPUP_LABELS);
    private final JSpinner popupSeconds = new JSpinner(new SpinnerNumberModel(20, 5, 120, 1));
    private final JTextField latitude = new JTextField(10);
    private final JTextField longitude = new JTextField(10);

    @Override
    public @Nls String getDisplayName() {
        return "ذكرني - Zakrne";
    }

    @Override
    public @Nullable JComponent createComponent() {
        method.removeAllItems();
        method.addItem("تلقائي حسب البلد");
        for (CalculationMethod m : CalculationMethod.values()) method.addItem(m.label);

        JButton browse = new JButton("اختيار…");
        browse.addActionListener(e -> {
            JFileChooser fc = new JFileChooser();
            fc.setFileFilter(new FileNameExtensionFilter("ملفات صوتية", "mp3", "wav", "ogg", "m4a"));
            if (fc.showOpenDialog(panel) == JFileChooser.APPROVE_OPTION) {
                adhanFile.setText(fc.getSelectedFile().getAbsolutePath());
            }
        });
        JPanel fileRow = new JPanel(new BorderLayout(6, 0));
        fileRow.add(adhanFile, BorderLayout.CENTER);
        fileRow.add(browse, BorderLayout.LINE_END);

        JPanel quietRow = new JPanel();
        quietRow.add(new JLabel("من"));
        quietRow.add(quietStart);
        quietRow.add(new JLabel("إلى"));
        quietRow.add(quietEnd);
        quietRow.add(new JLabel("(مثال 23:00 و 06:00، فارغ = بدون)"));

        JPanel locRow = new JPanel();
        locRow.add(new JLabel("خط العرض"));
        locRow.add(latitude);
        locRow.add(new JLabel("خط الطول"));
        locRow.add(longitude);

        custom.setLineWrap(true);

        panel = FormBuilder.createFormBuilder()
                .addComponent(title("الأذكار"))
                .addComponent(reminders)
                .addLabeledComponent("كل كم دقيقة:", interval)
                .addLabeledComponent("مدة بقاء الإشعار (ثوانٍ):", notificationSeconds)
                .addComponent(random)
                .addComponent(dhikrSound)
                .addLabeledComponent("ساعات الهدوء:", quietRow)
                .addComponent(includeSeed)
                .addLabeledComponent("أذكاري (ذكر في كل سطر):", new JScrollPane(custom), true)
                .addComponent(title("الصلاة"))
                .addComponent(prayer)
                .addLabeledComponent("طريقة الحساب:", method)
                .addComponent(hanafi)
                .addComponent(adhanSound)
                .addLabeledComponent("ملف الأذان (اختياري):", fileRow)
                .addLabeledComponent("تكرار التنبيه كل (دقائق، 0 = بدون):", repeat)
                .addLabeledComponent("أقصى عدد للتكرار:", maxRepeats)
                .addLabeledComponent("الموقع:", locRow)
                .addComponent(title("خارج بيئة التطوير"))
                .addLabeledComponent("نافذة في زاوية الشاشة:", popup)
                .addLabeledComponent("مدة بقاء نافذة الذكر (ثوانٍ):", popupSeconds)
                .addComponentFillVertically(new JPanel(), 0)
                .getPanel();
        panel.applyComponentOrientation(ComponentOrientation.RIGHT_TO_LEFT);
        reset();
        return panel;
    }

    private static JLabel title(String text) {
        JLabel l = new JLabel(text);
        l.setFont(l.getFont().deriveFont(java.awt.Font.BOLD, l.getFont().getSize2D() + 1));
        l.setBorder(BorderFactory.createEmptyBorder(10, 0, 4, 0));
        return l;
    }

    private String methodValue() {
        int i = method.getSelectedIndex();
        return i <= 0 ? "AUTO" : CalculationMethod.values()[i - 1].name();
    }

    private void selectMethod(String value) {
        method.setSelectedIndex(0);
        for (int i = 0; i < CalculationMethod.values().length; i++) {
            if (CalculationMethod.values()[i].name().equals(value)) method.setSelectedIndex(i + 1);
        }
    }

    private String popupValue() {
        return POPUP_VALUES[Math.max(0, popup.getSelectedIndex())];
    }

    @Override
    public boolean isModified() {
        ZakrneSettings.Data s = ZakrneSettings.get();
        return s.remindersEnabled != reminders.isSelected()
                || s.intervalMinutes != (int) interval.getValue()
                || s.randomOrder != random.isSelected()
                || s.dhikrSound != dhikrSound.isSelected()
                || s.notificationSeconds != (int) notificationSeconds.getValue()
                || !s.quietStart.equals(quietStart.getText().trim())
                || !s.quietEnd.equals(quietEnd.getText().trim())
                || s.includeSeed != includeSeed.isSelected()
                || !s.customAzkar.equals(custom.getText())
                || s.prayerEnabled != prayer.isSelected()
                || !s.method.equals(methodValue())
                || s.hanafi != hanafi.isSelected()
                || s.adhanSound != adhanSound.isSelected()
                || !s.adhanFile.equals(adhanFile.getText().trim())
                || s.repeatMinutes != (int) repeat.getValue()
                || s.maxRepeats != (int) maxRepeats.getValue()
                || !s.outsidePopup.equals(popupValue())
                || s.popupSeconds != (int) popupSeconds.getValue()
                || !s.latitude.equals(latitude.getText().trim())
                || !s.longitude.equals(longitude.getText().trim());
    }

    @Override
    public void apply() throws ConfigurationException {
        String qs = quietStart.getText().trim(), qe = quietEnd.getText().trim();
        if ((!qs.isEmpty() && Schedule.parseClock(qs) == null) || (!qe.isEmpty() && Schedule.parseClock(qe) == null)) {
            throw new ConfigurationException("ساعات الهدوء بصيغة 24 ساعة، مثل 23:00");
        }
        String lat = latitude.getText().trim(), lng = longitude.getText().trim();
        if ((!lat.isEmpty() || !lng.isEmpty())
                && (ZakrneSettings.parseCoord(lat, 90) == null || ZakrneSettings.parseCoord(lng, 180) == null)) {
            throw new ConfigurationException("الموقع غير صالح: خط العرض بين -90 و90، وخط الطول بين -180 و180");
        }
        ZakrneSettings.Data s = ZakrneSettings.get();
        s.remindersEnabled = reminders.isSelected();
        s.intervalMinutes = (int) interval.getValue();
        s.randomOrder = random.isSelected();
        s.dhikrSound = dhikrSound.isSelected();
        s.notificationSeconds = (int) notificationSeconds.getValue();
        s.quietStart = qs;
        s.quietEnd = qe;
        s.includeSeed = includeSeed.isSelected();
        s.customAzkar = custom.getText();
        s.prayerEnabled = prayer.isSelected();
        s.method = methodValue();
        s.hanafi = hanafi.isSelected();
        s.adhanSound = adhanSound.isSelected();
        s.adhanFile = adhanFile.getText().trim();
        s.repeatMinutes = (int) repeat.getValue();
        s.maxRepeats = (int) maxRepeats.getValue();
        s.outsidePopup = popupValue();
        s.popupSeconds = (int) popupSeconds.getValue();
        s.latitude = lat;
        s.longitude = lng;
        ZakrneService.getInstance().reload();
    }

    @Override
    public void reset() {
        ZakrneSettings.Data s = ZakrneSettings.get();
        reminders.setSelected(s.remindersEnabled);
        interval.setValue(ZakrneSettingsBounds.clamp(s.intervalMinutes, 5, 720));
        random.setSelected(s.randomOrder);
        dhikrSound.setSelected(s.dhikrSound);
        notificationSeconds.setValue(ZakrneSettingsBounds.clamp(s.notificationSeconds, 3, 60));
        quietStart.setText(s.quietStart);
        quietEnd.setText(s.quietEnd);
        includeSeed.setSelected(s.includeSeed);
        custom.setText(s.customAzkar);
        prayer.setSelected(s.prayerEnabled);
        selectMethod(s.method);
        hanafi.setSelected(s.hanafi);
        adhanSound.setSelected(s.adhanSound);
        adhanFile.setText(s.adhanFile);
        repeat.setValue(ZakrneSettingsBounds.clamp(s.repeatMinutes, 0, 60));
        maxRepeats.setValue(ZakrneSettingsBounds.clamp(s.maxRepeats, 1, 30));
        int pi = java.util.Arrays.asList(POPUP_VALUES).indexOf(s.outsidePopup);
        popup.setSelectedIndex(pi < 0 ? 2 : pi);
        popupSeconds.setValue(ZakrneSettingsBounds.clamp(s.popupSeconds, 5, 120));
        latitude.setText(s.latitude);
        longitude.setText(s.longitude);
    }

    @Override
    public void disposeUIResources() {
        panel = null;
    }

    private static final class ZakrneSettingsBounds {
        static int clamp(int v, int min, int max) {
            return Math.max(min, Math.min(max, v));
        }
    }
}
