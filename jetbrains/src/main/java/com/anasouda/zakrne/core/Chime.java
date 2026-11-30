package com.anasouda.zakrne.core;

/** نغمة تنبيه هادئة تُولَّد برمجياً (نفس نغمة نسخة VS Code): PCM أحادي 16 بت. */
public final class Chime {
    private Chime() {}

    public static final float SAMPLE_RATE = 22050f;

    public static byte[] pcm() {
        int samples = (int) (SAMPLE_RATE * 1.8);
        byte[] out = new byte[samples * 2];
        double[][] notes = {{523.25, 0, 0.5}, {659.25, 0.25, 0.45}, {783.99, 0.5, 0.4}};
        for (int i = 0; i < samples; i++) {
            double t = i / SAMPLE_RATE, v = 0;
            for (double[] n : notes) {
                if (t < n[1]) continue;
                double e = t - n[1];
                double env = Math.exp(-3.2 * e) * Math.min(1, e / 0.008);
                double ph = 2 * Math.PI * n[0] * e;
                v += n[2] * env * (Math.sin(ph) + 0.25 * Math.sin(2 * ph));
            }
            int s = (int) Math.round(Math.max(-1, Math.min(1, v * 0.6)) * 32767);
            out[2 * i] = (byte) s;
            out[2 * i + 1] = (byte) (s >> 8);
        }
        return out;
    }
}
