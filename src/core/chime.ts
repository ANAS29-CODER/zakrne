import { Buffer } from 'node:buffer';

/**
 * نغمة تنبيه هادئة تُولَّد برمجياً (ثلاث نغمات متتابعة تتلاشى).
 * لا ملفات صوتية مرفقة، فلا حقوق ولا حجم إضافي. الناتج WAV أحادي 16 بت.
 */
export function generateChimeWav(sampleRate = 22_050, seconds = 1.8): Buffer {
  const samples = Math.floor(sampleRate * seconds);
  const dataBytes = samples * 2;
  const buffer = Buffer.alloc(44 + dataBytes);

  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataBytes, 40);

  const notes = [
    { frequency: 523.25, start: 0, amplitude: 0.5 },
    { frequency: 659.25, start: 0.25, amplitude: 0.45 },
    { frequency: 783.99, start: 0.5, amplitude: 0.4 },
  ];

  for (let i = 0; i < samples; i++) {
    const t = i / sampleRate;
    let value = 0;
    for (const note of notes) {
      if (t < note.start) continue;
      const elapsed = t - note.start;
      const envelope = Math.exp(-3.2 * elapsed) * Math.min(1, elapsed / 0.008);
      const phase = 2 * Math.PI * note.frequency * elapsed;
      value += note.amplitude * envelope * (Math.sin(phase) + 0.25 * Math.sin(2 * phase));
    }
    const clipped = Math.max(-1, Math.min(1, value * 0.6));
    buffer.writeInt16LE(Math.round(clipped * 32767), 44 + i * 2);
  }
  return buffer;
}
