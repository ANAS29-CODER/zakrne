package com.anasouda.zakrne.platform;

import com.anasouda.zakrne.core.Chime;

import javax.sound.sampled.AudioFormat;
import javax.sound.sampled.AudioInputStream;
import javax.sound.sampled.AudioSystem;
import javax.sound.sampled.Clip;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Locale;

/**
 * تشغيل الصوت: النغمة وملفات WAV عبر Java مباشرة، وMP3 وغيرها عبر مشغّل النظام
 * (بدون shell، والمسار يُمرَّر كوسيط أو متغير بيئة لا كنص أمر).
 */
public final class SoundPlayer {
    private Clip clip;
    private Process process;

    public synchronized void playChime() throws Exception {
        stop();
        byte[] pcm = Chime.pcm();
        AudioFormat fmt = new AudioFormat(Chime.SAMPLE_RATE, 16, 1, true, false);
        AudioInputStream in = new AudioInputStream(new ByteArrayInputStream(pcm), fmt, pcm.length / 2);
        clip = AudioSystem.getClip();
        clip.open(in);
        clip.start();
    }

    /** يشغّل ملف المستخدم إن وُجد، وإلا النغمة. */
    public synchronized void playFileOrChime(String path) throws Exception {
        File f = path == null || path.isBlank() ? null : new File(path.trim());
        if (f == null || !f.isAbsolute() || !f.isFile()) {
            playChime();
            return;
        }
        stop();
        String name = f.getName().toLowerCase(Locale.ROOT);
        if (name.endsWith(".wav")) {
            clip = AudioSystem.getClip();
            clip.open(AudioSystem.getAudioInputStream(f));
            clip.start();
            return;
        }
        ProcessBuilder pb = systemPlayer(f.getAbsolutePath());
        if (pb == null) {
            playChime();
            return;
        }
        pb.redirectErrorStream(true).redirectOutput(ProcessBuilder.Redirect.DISCARD);
        process = pb.start();
    }

    public synchronized void stop() {
        if (clip != null) {
            clip.stop();
            clip.close();
            clip = null;
        }
        if (process != null) {
            process.destroy();
            process = null;
        }
    }

    private static final String WIN_SCRIPT = String.join("; ",
            "$ErrorActionPreference = 'Stop'",
            "Add-Type -AssemblyName PresentationCore",
            "$p = New-Object System.Windows.Media.MediaPlayer",
            "$p.Open([Uri]$env:ZAKRNE_AUDIO_FILE)",
            "$p.Play()",
            "$i = 0; while (-not $p.NaturalDuration.HasTimeSpan -and $i -lt 100) { Start-Sleep -Milliseconds 100; $i++ }",
            "if ($p.NaturalDuration.HasTimeSpan) { Start-Sleep -Milliseconds ([int]$p.NaturalDuration.TimeSpan.TotalMilliseconds + 400) }",
            "$p.Close()");

    private static ProcessBuilder systemPlayer(String file) {
        String os = System.getProperty("os.name", "").toLowerCase(Locale.ROOT);
        if (os.contains("mac")) return new ProcessBuilder("afplay", file);
        if (os.contains("win")) {
            String encoded = Base64.getEncoder().encodeToString(WIN_SCRIPT.getBytes(StandardCharsets.UTF_16LE));
            ProcessBuilder pb = new ProcessBuilder("powershell.exe", "-STA", "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded);
            pb.environment().put("ZAKRNE_AUDIO_FILE", file);
            return pb;
        }
        for (List<String> cmd : List.of(
                List.of("mpg123", "-q"),
                List.of("ffplay", "-nodisp", "-autoexit", "-loglevel", "quiet"),
                List.of("mpv", "--no-video", "--really-quiet"),
                List.of("cvlc", "--play-and-exit", "--quiet"))) {
            if (onPath(cmd.get(0))) {
                ProcessBuilder pb = new ProcessBuilder(cmd);
                pb.command().add(file);
                return pb;
            }
        }
        return null;
    }

    private static boolean onPath(String bin) {
        String path = System.getenv("PATH");
        if (path == null) return false;
        for (String dir : path.split(File.pathSeparator)) {
            File f = new File(dir, bin);
            if (f.isFile() && f.canExecute()) return true;
        }
        return false;
    }
}
