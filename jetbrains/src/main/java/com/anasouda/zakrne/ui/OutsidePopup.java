package com.anasouda.zakrne.ui;

import javax.swing.BorderFactory;
import javax.swing.Box;
import javax.swing.BoxLayout;
import javax.swing.JComponent;
import javax.swing.JLabel;
import javax.swing.JPanel;
import javax.swing.JWindow;
import javax.swing.SwingConstants;
import javax.swing.Timer;
import javax.swing.UIManager;
import java.awt.BorderLayout;
import java.awt.Color;
import java.awt.ComponentOrientation;
import java.awt.Cursor;
import java.awt.Dimension;
import java.awt.Font;
import java.awt.GraphicsEnvironment;
import java.awt.Rectangle;
import java.awt.event.MouseAdapter;
import java.awt.event.MouseEvent;

/**
 * نافذة صغيرة في زاوية الشاشة فوق كل البرامج، لا تأخذ التركيز، تُغلق وحدها أو بالنقر.
 * تُستخدم فقط عندما تكون نافذة بيئة التطوير غير نشطة. تعمل على ويندوز وماك ولينكس.
 * يجب استدعاؤها من خيط الواجهة (EDT).
 */
public final class OutsidePopup {
    private OutsidePopup() {}

    private static final Color BG = new Color(30, 28, 26);
    private static final Color BORDER = new Color(60, 55, 50);
    private static final Color ACCENT = new Color(0xE4, 0x57, 0x3D);
    private static final Color TITLE = new Color(232, 160, 150);
    private static final Color BODY = new Color(246, 239, 227);
    private static final Color BRAND = new Color(133, 124, 112);

    private static JWindow current;

    public static void show(String title, String body, int seconds) {
        if (current != null) current.dispose();

        Font base = UIManager.getFont("Label.font");
        if (base == null) base = new Font(Font.DIALOG, Font.PLAIN, 13);
        int width = 400;

        JWindow w = new JWindow();
        w.setAlwaysOnTop(true);
        w.setFocusableWindowState(false);

        JPanel root = new JPanel(new BorderLayout());
        root.setBackground(BG);
        root.setBorder(BorderFactory.createLineBorder(BORDER));

        JPanel accent = new JPanel();
        accent.setBackground(ACCENT);
        accent.setPreferredSize(new Dimension(width, 4));
        root.add(accent, BorderLayout.NORTH);

        JPanel content = new JPanel();
        content.setOpaque(false);
        content.setLayout(new BoxLayout(content, BoxLayout.Y_AXIS));
        content.setBorder(BorderFactory.createEmptyBorder(14, 18, 12, 18));

        content.add(label(title, base.deriveFont(Font.BOLD, base.getSize2D() + 1), TITLE, width));
        content.add(Box.createVerticalStrut(6));
        content.add(label(body, base.deriveFont(base.getSize2D() + 8), BODY, width));
        content.add(Box.createVerticalStrut(8));
        JLabel brand = label("ذكرني", base.deriveFont(base.getSize2D() - 2), BRAND, width);
        brand.setHorizontalAlignment(SwingConstants.LEFT);
        content.add(brand);
        root.add(content, BorderLayout.CENTER);
        root.applyComponentOrientation(ComponentOrientation.RIGHT_TO_LEFT);

        MouseAdapter close = new MouseAdapter() {
            @Override
            public void mouseClicked(MouseEvent e) {
                w.dispose();
            }
        };
        root.addMouseListener(close);
        root.setCursor(Cursor.getPredefinedCursor(Cursor.HAND_CURSOR));

        w.setContentPane(root);
        w.pack();
        w.setSize(new Dimension(width, w.getHeight()));
        Rectangle area = GraphicsEnvironment.getLocalGraphicsEnvironment().getMaximumWindowBounds();
        w.setLocation(area.x + area.width - w.getWidth() - 16, area.y + area.height - w.getHeight() - 16);

        Timer life = new Timer(Math.max(3, seconds) * 1000, e -> w.dispose());
        life.setRepeats(false);
        life.start();

        current = w;
        w.setVisible(true);
    }

    private static JLabel label(String text, Font font, Color color, int width) {
        // HTML يسمح بالالتفاف؛ النص يُهرَّب حتى لا يُفسَّر كوسوم.
        String safe = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
        JLabel l = new JLabel("<html><div dir='rtl' style='width:" + (width - 40) + "px;text-align:right'>" + safe + "</div></html>");
        l.setFont(font);
        l.setForeground(color);
        l.setHorizontalAlignment(SwingConstants.RIGHT);
        l.setAlignmentX(JComponent.RIGHT_ALIGNMENT);
        return l;
    }
}
