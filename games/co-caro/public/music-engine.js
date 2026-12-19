/* Nhạc nền Cờ Caro: nhạc tạo bằng Web Audio (không cần file, không bản quyền)
 * + phát file mp3/ogg/wav đặt trong thư mục public/music/.
 * Dùng: const music = new CaroMusic(); music.apply({ enabled, trackId, volume }); music.duck(true/false)
 */
(function () {
  'use strict';

  const NOTE = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  // Mỗi bài synth: bpm, stepsPerBeat và hàm step() được gọi cho từng bước nhạc.
  const SYNTH_TRACKS = [
    { id: 'synth:zen', name: '🎋 Đàn tranh thư thái', bpm: 66 },
    { id: 'synth:lofi', name: '☕ Lo-fi chill', bpm: 76 },
    { id: 'synth:piano', name: '🎹 Piano trầm tư', bpm: 58 },
    { id: 'synth:flute', name: '🪈 Sáo trúc đồng quê', bpm: 60 },
  ];

  class CaroMusic {
    constructor() {
      this.cfg = { enabled: false, trackId: 'synth:zen', volume: 0.35 };
      this.files = [];
      this.ctx = null;
      this.master = null;
      this.reverb = null;
      this.timer = null;
      this.step = 0;
      this.nextTime = 0;
      this.playingId = null;
      this.audioEl = null;
      this.ducked = false;
      this.fileIndex = 0;
      this.melodyIdx = 0;
    }

    static get tracks() { return SYNTH_TRACKS; }

    setFiles(files) { this.files = Array.isArray(files) ? files : []; }

    allTracks() {
      const list = SYNTH_TRACKS.map((t) => ({ id: t.id, name: t.name }));
      if (this.files.length > 0) {
        list.push({ id: 'files:all', name: '💿 Tất cả file mp3 (xoay vòng)' });
        this.files.forEach((f) => list.push({ id: f.id, name: '💿 ' + f.name }));
      }
      return list;
    }

    /* ---------- Điều khiển ---------- */
    apply(cfg) {
      const prev = this.cfg;
      this.cfg = Object.assign({}, prev, cfg || {});
      this.cfg.volume = Math.min(1, Math.max(0, Number(this.cfg.volume) || 0));
      this.updateVolume();
      if (!this.cfg.enabled) {
        this.stopAll();
        return;
      }
      if (this.playingId !== this.cfg.trackId) {
        this.stopAll();
        this.start();
      } else if (this.ctx && this.ctx.state === 'suspended') {
        this.resume();
      }
    }

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      if (this.audioEl && this.audioEl.paused && this.cfg.enabled) this.audioEl.play().catch(() => {});
      if (this.cfg.enabled && !this.playingId) this.start();
    }

    duck(on) {
      this.ducked = Boolean(on);
      this.updateVolume();
    }

    effectiveVolume() {
      return this.cfg.volume * (this.ducked ? 0.3 : 1);
    }

    updateVolume() {
      const v = this.effectiveVolume();
      if (this.master && this.ctx) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.25);
      }
      if (this.audioEl) this.audioEl.volume = Math.min(1, v);
    }

    /* ---------- Khởi động / dừng ---------- */
    start() {
      if (!this.cfg.enabled) return;
      const id = this.cfg.trackId;
      if (id.startsWith('file:') || id === 'files:all') {
        this.startFile(id);
      } else {
        this.startSynth(id);
      }
    }

    stopAll() {
      if (this.timer) { clearTimeout(this.timer); this.timer = null; }
      if (this.audioEl) {
        try { this.audioEl.pause(); } catch (_) {}
        this.audioEl.onended = null;
        this.audioEl.onerror = null;
        this.audioEl = null;
      }
      this.playingId = null;
    }

    /* ---------- File mp3 ---------- */
    startFile(id) {
      if (this.files.length === 0) return;
      const playlist = id === 'files:all' ? this.files : this.files.filter((f) => f.id === id);
      if (playlist.length === 0) return;
      this.playingId = id;
      this.fileIndex = this.fileIndex % playlist.length;
      const playNext = () => {
        if (this.playingId !== id) return;
        const item = playlist[this.fileIndex % playlist.length];
        const el = new Audio(item.url);
        el.volume = Math.min(1, this.effectiveVolume());
        el.loop = playlist.length === 1;
        el.onended = () => { this.fileIndex += 1; playNext(); };
        el.onerror = () => { this.fileIndex += 1; if (playlist.length > 1) setTimeout(playNext, 500); };
        this.audioEl = el;
        el.play().catch(() => { /* chờ người dùng bấm để mở khóa âm thanh */ });
      };
      playNext();
    }

    /* ---------- Nhạc synth ---------- */
    ensureCtx() {
      if (this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.effectiveVolume();
      this.master.connect(this.ctx.destination);

      // Reverb đơn giản từ nhiễu giảm dần
      const len = Math.floor(this.ctx.sampleRate * 2.6);
      const impulse = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch += 1) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < len; i += 1) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
        }
      }
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = impulse;
      const wet = this.ctx.createGain();
      wet.gain.value = 0.38;
      this.reverb.connect(wet);
      wet.connect(this.master);
      return this.ctx;
    }

    startSynth(id) {
      const track = SYNTH_TRACKS.find((t) => t.id === id) || SYNTH_TRACKS[0];
      const ctx = this.ensureCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      this.playingId = id;
      this.step = 0;
      this.melodyIdx = 0;
      this.nextTime = ctx.currentTime + 0.15;
      const stepDur = 60 / track.bpm / 2; // mỗi bước = nửa phách
      const tick = () => {
        if (this.playingId !== id) return;
        // Nếu bị treo (trình duyệt chặn autoplay) thì thử lại sau, không đẩy lịch dồn
        if (ctx.state !== 'running') {
          ctx.resume().catch(() => {});
          this.nextTime = ctx.currentTime + 0.15;
          this.timer = setTimeout(tick, 600);
          return;
        }
        while (this.nextTime < ctx.currentTime + 0.6) {
          this.playStep(id, this.step, this.nextTime, stepDur);
          this.nextTime += stepDur;
          this.step += 1;
        }
        this.timer = setTimeout(tick, 150);
      };
      tick();
    }

    /* Một nốt có bao âm (attack/decay) */
    tone(freq, start, dur, opts) {
      const o = Object.assign({ type: 'sine', gain: 0.1, attack: 0.01, filter: 0, send: 0.6, vib: 0 }, opts || {});
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = o.type;
      osc.frequency.setValueAtTime(freq, start);
      if (o.vib) {
        const lfo = ctx.createOscillator();
        const lg = ctx.createGain();
        lfo.frequency.value = 5.2;
        lg.gain.value = freq * o.vib;
        lfo.connect(lg);
        lg.connect(osc.frequency);
        lfo.start(start);
        lfo.stop(start + dur + 0.2);
      }
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(o.gain, start + o.attack);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      let node = osc;
      if (o.filter) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = o.filter;
        osc.connect(f);
        node = f;
      }
      node.connect(g);
      g.connect(this.master);
      if (o.send > 0 && this.reverb) {
        const s = ctx.createGain();
        s.gain.value = o.send;
        g.connect(s);
        s.connect(this.reverb);
      }
      osc.start(start);
      osc.stop(start + dur + 0.1);
    }

    noiseHit(start, dur, gain, hp) {
      const ctx = this.ctx;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = hp;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(start);
    }

    kick(start) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.setValueAtTime(120, start);
      osc.frequency.exponentialRampToValueAtTime(44, start + 0.14);
      g.gain.setValueAtTime(0.28, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.25);
    }

    pickFrom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

    playStep(id, step, t, stepDur) {
      if (id === 'synth:zen') return this.stepZen(step, t, stepDur);
      if (id === 'synth:lofi') return this.stepLofi(step, t, stepDur);
      if (id === 'synth:piano') return this.stepPiano(step, t, stepDur);
      return this.stepFlute(step, t, stepDur);
    }

    /* Đàn tranh: gam ngũ cung Đô (C D E G A), nốt gảy ngắn + nền ngân dài */
    stepZen(step, t, d) {
      const pent = [0, 2, 4, 7, 9];
      const base = 60; // C4
      const bar = step % 16;
      if (bar === 0) {
        const root = this.pickFrom([48, 43, 45]); // C3, G2, A2
        this.tone(NOTE(root), t, d * 15, { type: 'sine', gain: 0.07, attack: 0.9, filter: 600, send: 0.5 });
        this.tone(NOTE(root + 7), t, d * 15, { type: 'sine', gain: 0.035, attack: 1.4, filter: 700, send: 0.5 });
      }
      if (step % 2 === 0 && Math.random() < 0.62) {
        this.melodyIdx = Math.max(0, Math.min(14, this.melodyIdx + this.pickFrom([-2, -1, -1, 0, 1, 1, 2])));
        const oct = Math.floor(this.melodyIdx / 5);
        const midi = base + pent[this.melodyIdx % 5] + oct * 12;
        this.tone(NOTE(midi), t, d * 5, { type: 'triangle', gain: 0.13, attack: 0.004, filter: 3200, send: 0.7 });
        this.tone(NOTE(midi) * 2.01, t, d * 1.5, { type: 'sine', gain: 0.025, attack: 0.002, send: 0.6 });
      }
    }

    /* Lo-fi: Am7 - Dm7 - G7 - Cmaj7, piano điện + trống nhẹ */
    stepLofi(step, t, d) {
      const chords = [
        [57, 60, 64, 67], // Am7
        [50, 57, 60, 65], // Dm7
        [55, 59, 62, 65], // G7
        [48, 55, 59, 64], // Cmaj7
      ];
      const pos = step % 16;
      const chord = chords[Math.floor(step / 16) % 4];
      if (pos === 0 || pos === 6 || pos === 10) {
        chord.forEach((m, i) => {
          this.tone(NOTE(m), t + i * 0.012, d * (pos === 0 ? 5 : 3), {
            type: 'triangle', gain: 0.07, attack: 0.015, filter: 1500, send: 0.45,
          });
        });
      }
      if (pos === 0) this.tone(NOTE(chord[0] - 12), t, d * 6, { type: 'sine', gain: 0.12, attack: 0.02, filter: 400, send: 0.1 });
      if (pos === 0 || pos === 8) this.kick(t);
      if (pos === 4 || pos === 12) this.noiseHit(t, 0.12, 0.05, 1800);
      if (pos % 2 === 0) this.noiseHit(t, 0.04, 0.018, 7000);
      if (pos % 4 === 2 && Math.random() < 0.45) {
        const scale = [0, 3, 5, 7, 10];
        const midi = chord[0] + 24 + this.pickFrom(scale);
        this.tone(NOTE(midi), t, d * 2.5, { type: 'sine', gain: 0.07, attack: 0.01, send: 0.7 });
      }
    }

    /* Piano trầm: rải hợp âm chậm C - Am - F - G */
    stepPiano(step, t, d) {
      const chords = [
        [48, 55, 60, 64, 67],
        [45, 52, 60, 64, 69],
        [41, 53, 60, 65, 69],
        [43, 55, 59, 62, 67],
      ];
      const chord = chords[Math.floor(step / 16) % 4];
      const pos = step % 16;
      const arp = [0, 2, 3, 4, 3, 2, 1, 3];
      if (pos % 2 === 0) {
        const m = chord[arp[(pos / 2) % arp.length]];
        this.tone(NOTE(m), t, d * 8, { type: 'triangle', gain: 0.11, attack: 0.008, filter: 2200, send: 0.65 });
        this.tone(NOTE(m) * 2, t, d * 3, { type: 'sine', gain: 0.02, attack: 0.005, send: 0.6 });
      }
      if (pos === 0) this.tone(NOTE(chord[0] - 12), t, d * 14, { type: 'sine', gain: 0.09, attack: 0.05, filter: 300, send: 0.3 });
    }

    /* Sáo trúc: giai điệu ngũ cung kéo dài có rung nhẹ trên nền ngân */
    stepFlute(step, t, d) {
      const pent = [0, 2, 4, 7, 9];
      const base = 67; // G4
      const pos = step % 32;
      if (pos === 0) {
        const root = this.pickFrom([43, 38, 40]);
        this.tone(NOTE(root), t, d * 31, { type: 'sine', gain: 0.06, attack: 1.8, filter: 500, send: 0.5 });
        this.tone(NOTE(root + 12), t, d * 31, { type: 'sine', gain: 0.03, attack: 2.4, filter: 600, send: 0.5 });
      }
      if (pos % 4 === 0 && Math.random() < 0.7) {
        this.melodyIdx = Math.max(0, Math.min(9, this.melodyIdx + this.pickFrom([-2, -1, 0, 1, 2])));
        const midi = base + pent[this.melodyIdx % 5] + Math.floor(this.melodyIdx / 5) * 12;
        const len = this.pickFrom([3, 4, 6]);
        this.tone(NOTE(midi), t, d * len, { type: 'sine', gain: 0.11, attack: 0.12, filter: 2600, send: 0.7, vib: 0.006 });
        this.tone(NOTE(midi) * 2, t, d * len, { type: 'sine', gain: 0.015, attack: 0.15, send: 0.7 });
      }
    }
  }

  window.CaroMusic = CaroMusic;
})();
