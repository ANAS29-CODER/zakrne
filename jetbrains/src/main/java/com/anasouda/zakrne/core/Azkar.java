package com.anasouda.zakrne.core;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;

/** الأذكار: القائمة المختارة، وأذكار المستخدم، والاختيار العشوائي بلا تكرار قبل اكتمال الدورة. */
public final class Azkar {
    private Azkar() {}

    /** أذكار قصيرة صحيحة مأثورة (نفس قائمة نسخة VS Code). */
    public static final List<String> SEED = List.of(
            "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ",
            "سُبْحَانَ اللَّهِ الْعَظِيمِ",
            "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ",
            "أَسْتَغْفِرُ اللَّهَ",
            "لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ",
            "اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ",
            "حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ",
            "سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَٰهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ"
    );

    /** يحوّل نص المستخدم (ذكر في كل سطر) إلى قائمة نظيفة. */
    public static List<String> parseCustom(String text) {
        List<String> out = new ArrayList<>();
        if (text == null) return out;
        for (String line : text.split("\\R")) {
            String t = line.strip();
            if (!t.isEmpty() && t.length() <= 2000) out.add(t);
            if (out.size() >= 500) break;
        }
        return out;
    }

    public static List<String> collection(boolean includeSeed, String customText) {
        List<String> all = new ArrayList<>();
        if (includeSeed) all.addAll(SEED);
        all.addAll(parseCustom(customText));
        return all.isEmpty() ? new ArrayList<>(SEED) : all;
    }

    /** «كيس الخلط»: كل ذكر يظهر مرة قبل أن يتكرر أي ذكر. */
    public static final class Picker {
        private final List<String> items;
        private final boolean random;
        private final Random rnd;
        private final List<Integer> bag = new ArrayList<>();
        private int index = -1;
        private int last = -1;

        public Picker(List<String> items, boolean random) {
            this(items, random, new Random());
        }

        Picker(List<String> items, boolean random, Random rnd) {
            this.items = List.copyOf(items);
            this.random = random;
            this.rnd = rnd;
        }

        public synchronized String next() {
            if (items.isEmpty()) return null;
            if (!random) {
                index = (index + 1) % items.size();
                return items.get(index);
            }
            if (bag.isEmpty()) {
                for (int i = 0; i < items.size(); i++) bag.add(i);
                Collections.shuffle(bag, rnd);
                if (bag.size() > 1 && bag.get(bag.size() - 1) == last) Collections.swap(bag, 0, bag.size() - 1);
            }
            last = bag.remove(bag.size() - 1);
            return items.get(last);
        }
    }
}
