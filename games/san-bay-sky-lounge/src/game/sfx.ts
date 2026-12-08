import { voice } from '../live/voice';
import { GAME } from './config';

/**
 * Âm thanh tạo bằng Web Audio (không cần file): chuông sân bay, tiếng bíp quét vé, giấy bay, động cơ, nhạc nền lo-fi.
 * Chỉ trang stage đang phát tiếng mới kêu (voice.enabled), tránh 2 trang cùng kêu.
 * Nhạc nền tự giảm còn một nửa khi giọng đọc đang nói.
 */
class Sfx {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  muted = false;

  private ac() {
    if (!voice.enabled) return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = GAME.volume.sfx;
      this.sfxGain.connect(this.ctx.destination);
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0;
      this.bgmGain.connect(this.ctx.destination);
      this.startBgm();
      // ducking: giọng đang đọc thì nhạc nền còn 50%
      setInterval(() => {
        if (!this.ctx || !this.bgmGain) return;
        const target = this.muted ? 0 : GAME.volume.bgm * (voice.quietForMs() < 200 ? 0.5 : 1);
        this.bgmGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
      }, 200);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.muted ? null : this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.sfxGain) this.sfxGain.gain.value = this.muted ? 0 : GAME.volume.sfx;
  }

  private tone(freq: number, at: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, to?: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.sfxGain!);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  private noise(dur: number) {
    const c = this.ctx!;
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    return src;
  }

  /** Ding-dong-ding của loa sân bay */
  chime() {
    const c = this.ac();
    if (!c) return;
    const t = c.currentTime;
    [659.25, 523.25, 783.99].forEach((f, i) => {
      this.tone(f, t + i * 0.42, 1.3, 'sine', 0.28);
      this.tone(f * 2, t + i * 0.42, 0.6, 'sine', 0.05);
    });
  }

  /** Bíp quét vé + tiếng pop */
  beep() {
    const c = this.ac();
    if (!c) return;
    const t = c.currentTime;
    this.tone(1760, t, 0.08, 'square', 0.06);
    this.tone(420, t + 0.02, 0.12, 'sine', 0.18, 900);
    // cộp: con dấu hộ chiếu đập xuống (khớp hiệu ứng đóng dấu ở quầy)
    this.tone(140, t + 0.42, 0.14, 'sine', 0.35, 60);
    this.tone(900, t + 0.42, 0.03, 'square', 0.04);
  }

  /** Lấp lánh khi hiện vé vàng */
  sparkle() {
    const c = this.ac();
    if (!c) return;
    const t = c.currentTime;
    [1568, 2093, 2637, 3136].forEach((f, i) => this.tone(f, t + i * 0.07, 0.35, 'triangle', 0.08));
  }

  /** Tiếng giấy bay + lấp lánh (mưa bưu thiếp) */
  whoosh() {
    const c = this.ac();
    if (!c) return;
    const t = c.currentTime;
    const n = this.noise(1.6);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(3500, t + 0.8);
    f.frequency.exponentialRampToValueAtTime(800, t + 1.6);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.4, t + 0.3);
    g.gain.linearRampToValueAtTime(0, t + 1.6);
    n.connect(f).connect(g).connect(this.sfxGain!);
    n.start(t);
    for (let i = 0; i < 8; i++) this.tone(1800 + Math.random() * 2400, t + 0.3 + i * 0.12, 0.3, 'triangle', 0.05);
  }

  /** Động cơ phản lực gầm dần lên trong `sec` giây */
  engine(sec: number) {
    const c = this.ac();
    if (!c) return;
    const t = c.currentTime;
    const n = this.noise(sec + 0.5);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(200, t);
    f.frequency.exponentialRampToValueAtTime(2600, t + sec);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5, t + sec * 0.7);
    g.gain.linearRampToValueAtTime(0, t + sec + 0.4);
    n.connect(f).connect(g).connect(this.sfxGain!);
    n.start(t);
    this.tone(90, t, sec, 'sawtooth', 0.05, 260);
  }

  /** Nhạc nền lo-fi: 4 hợp âm êm + giai điệu rải, lặp mãi */
  private startBgm() {
    const c = this.ctx!;
    const out = c.createBiquadFilter();
    out.type = 'lowpass';
    out.frequency.value = 1400;
    out.connect(this.bgmGain!);
    const chords = [
      [220, 261.63, 329.63, 392], // Am7
      [174.61, 220, 261.63, 329.63], // Fmaj7
      [196, 246.94, 293.66, 349.23], // G7
      [164.81, 207.65, 246.94, 329.63], // E7
    ];
    const beat = 0.75; // ~80 bpm
    let bar = 0;
    let next = c.currentTime + 0.1;
    const play = (f: number, at: number, dur: number, vol: number, type: OscillatorType) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.08);
      g.gain.setTargetAtTime(0, at + dur * 0.6, dur * 0.25);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + dur + 0.5);
    };
    const schedule = () => {
      while (next < c.currentTime + 2) {
        const ch = chords[bar % chords.length];
        ch.forEach((f) => play(f, next, beat * 4, 0.05, 'triangle'));
        play(ch[0] / 2, next, beat * 2, 0.09, 'sine');
        play(ch[0] / 2, next + beat * 2, beat * 2, 0.07, 'sine');
        [2, 1, 3, 2, 1, 3, 2, 0].forEach((k, i) => {
          if (Math.random() < 0.7) play(ch[k] * 2, next + i * beat * 0.5, beat * 0.6, 0.025, 'sine');
        });
        next += beat * 4;
        bar++;
      }
    };
    schedule();
    setInterval(schedule, 500);
  }
}

export const sfx = new Sfx();
