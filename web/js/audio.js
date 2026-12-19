// Procedural audio for Laser Cats: every level gets its own tune, built at
// run time with WebAudio from a style (lullaby, funk, jazz, ...) and the
// level's seed, and every game event gets a synthesized sound effect.
// No audio files are shipped.

const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixo: [0, 2, 4, 5, 7, 9, 10],
  penta: [0, 2, 4, 7, 9],
  blues: [0, 3, 5, 6, 7, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
};

// Chord progressions as scale degrees (0-based).
const PROGS = {
  pop: [[0, 4, 5, 3], [0, 5, 3, 4], [5, 3, 0, 4]],
  jazz: [[1, 4, 0, 0], [0, 5, 1, 4], [2, 5, 1, 4]],
  blues: [[0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4]],
  minor: [[0, 5, 2, 6], [0, 3, 4, 0], [0, 6, 5, 4]],
  march: [[0, 3, 4, 0], [0, 4, 0, 4]],
  baroque: [[0, 3, 6, 2, 5, 1, 4, 0]],
};

// style: tempo, scale, progression, instruments, drum pattern, swing
const STYLES = {
  lullaby: { bpm: [72, 84], scale: 'major', prog: 'pop', lead: 'triangle', pad: 'sine', bass: 'sine', drums: 'soft', swing: 0, oct: 72, density: 0.45 },
  funk: { bpm: [100, 112], scale: 'dorian', prog: 'minor', lead: 'square', pad: 'sawtooth', bass: 'square', drums: 'funk', swing: 0.05, oct: 72, density: 0.7 },
  jazz: { bpm: [120, 140], scale: 'dorian', prog: 'jazz', lead: 'triangle', pad: 'triangle', bass: 'triangle', drums: 'swing', swing: 0.33, oct: 72, density: 0.6, walk: true },
  pop: { bpm: [112, 124], scale: 'major', prog: 'pop', lead: 'square', pad: 'sawtooth', bass: 'triangle', drums: 'pop', swing: 0, oct: 72, density: 0.65 },
  bossa: { bpm: [128, 140], scale: 'major', prog: 'jazz', lead: 'sine', pad: 'triangle', bass: 'sine', drums: 'bossa', swing: 0, oct: 72, density: 0.5 },
  march: { bpm: [108, 116], scale: 'major', prog: 'march', lead: 'square', pad: 'triangle', bass: 'triangle', drums: 'march', swing: 0, oct: 72, density: 0.6 },
  folk: { bpm: [96, 110], scale: 'mixo', prog: 'march', lead: 'triangle', pad: 'triangle', bass: 'sine', drums: 'soft', swing: 0.2, oct: 74, density: 0.7 },
  swing: { bpm: [140, 160], scale: 'blues', prog: 'blues', lead: 'square', pad: 'triangle', bass: 'triangle', drums: 'swing', swing: 0.33, oct: 72, density: 0.65, walk: true },
  tango: { bpm: [110, 120], scale: 'harmonic', prog: 'minor', lead: 'sawtooth', pad: 'triangle', bass: 'square', drums: 'tango', swing: 0, oct: 72, density: 0.6 },
  baroque: { bpm: [100, 112], scale: 'major', prog: 'baroque', lead: 'triangle', pad: 'square', bass: 'triangle', drums: 'none', swing: 0, oct: 74, density: 0.9, arp: true },
  synth: { bpm: [116, 126], scale: 'minor', prog: 'minor', lead: 'sawtooth', pad: 'sawtooth', bass: 'sawtooth', drums: 'pop', swing: 0, oct: 72, density: 0.75, arp: true },
  boss: { bpm: [148, 156], scale: 'harmonic', prog: 'minor', lead: 'sawtooth', pad: 'square', bass: 'sawtooth', drums: 'boss', swing: 0, oct: 72, density: 0.8, arp: true },
  mega: { bpm: [160, 168], scale: 'harmonic', prog: 'minor', lead: 'square', pad: 'sawtooth', bass: 'sawtooth', drums: 'boss', swing: 0, oct: 74, density: 0.9, arp: true },
  title: { bpm: [116, 116], scale: 'major', prog: 'pop', lead: 'square', pad: 'triangle', bass: 'triangle', drums: 'pop', swing: 0.1, oct: 72, density: 0.6 },
};
export const MUSIC_STYLES = Object.keys(STYLES);

// drum patterns over 16 steps: k kick, s snare, h hat, o open hat, r rim
const DRUMS = {
  none: '',
  soft: 'k...............|........r.......|....h.......h...',
  pop: 'k.......k.k.....|....s.......s...|h.h.h.h.h.h.h.ho',
  funk: 'k..k..k...k.....|....s..s.s..s...|hhhhhhhhhhhhhhho',
  swing: 'k.......k.......|....r.......r...|h..h.h..h..h.h..',
  bossa: 'k..k.k..k..k.k..|r..r..r...r..r..|h.h.h.h.h.h.h.h.',
  march: 'k.......k.......|..s.s.s...s.s.ss|h...h...h...h...',
  tango: 'k...k...k...k.k.|..........s.....|h.......h.......',
  boss: 'k.k.k..kk.k.k..k|....s.......s..s|hhhhhhhhhhhhhhhh',
};

export class Audio {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.8, music: 0.55, sfx: 0.8 };
    this.muted = false;
    this.cur = null;
    this.timer = null;
    this.last = {};
  }

  /** Must be called from a user gesture before anything is heard. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -14;
      this.comp.ratio.value = 4;
      this.master.connect(this.comp).connect(c.destination);
      this.musicBus = c.createGain();
      this.sfxBus = c.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      // a small room reverb for the music
      this.verb = c.createConvolver();
      this.verb.buffer = this.impulse(1.6);
      const wet = c.createGain();
      wet.gain.value = 0.22;
      this.verbIn = c.createGain();
      this.verbIn.connect(this.verb).connect(wet).connect(this.musicBus);
      this.noiseBuf = this.makeNoise();
      this.apply();
      if (this.pending) { const p = this.pending; this.pending = null; this.play(p.style, p.seed); }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolumes(v) { Object.assign(this.vol, v); this.apply(); }
  setMuted(m) { this.muted = m; this.apply(); }

  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.5, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx * 0.7, t, 0.05);
  }

  impulse(sec) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6);
    }
    return b;
  }

  makeNoise() {
    const c = this.ctx, n = c.sampleRate;
    const b = c.createBuffer(1, n, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  // --- music --------------------------------------------------------------------------------

  /** Start the tune for a style and seed (each level has its own). */
  play(style, seed = 1) {
    if (!this.ctx) { this.pending = { style, seed }; return; }
    const key = style + ':' + seed;
    if (this.cur && this.cur.key === key) return;
    this.stop();
    const st = STYLES[style] || STYLES.pop;
    const r = rng(seed * 7919 + style.length * 131);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const bpm = st.bpm[0] + Math.round(r() * (st.bpm[1] - st.bpm[0]));
    const root = st.oct - 12 + pick([0, 2, 3, 5, 7, -2, -4]);
    const scale = SCALES[st.scale];
    const prog = pick(PROGS[st.prog]);
    // two melodic phrases (A and B), each 2 bars of 8 eighths, from a motif
    const phrase = () => {
      const notes = [];
      let deg = pick([0, 2, 4, 7]);
      for (let i = 0; i < 16; i++) {
        if (r() > st.density && i % 4 !== 0) { notes.push(null); continue; }
        deg += pick([-2, -1, -1, 0, 1, 1, 2, 3, -3]);
        deg = Math.max(-2, Math.min(11, deg));
        notes.push({ deg, len: r() < 0.25 ? 2 : 1 });
      }
      return notes;
    };
    const A = phrase(), B = phrase();
    const form = pick([['A', 'A', 'B', 'A'], ['A', 'B', 'A', 'B'], ['A', 'A', 'B', 'B']]);
    const leadWave = st.lead, padWave = st.pad, bassWave = st.bass;
    this.cur = { key, style, st, bpm, root, scale, prog, A, B, form, step: 0, next: this.ctx.currentTime + 0.08, leadWave, padWave, bassWave, r, drums: DRUMS[st.drums] || '' };
    this.timer = setInterval(() => this.schedule(), 30);
    this.schedule();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.cur = null;
  }

  fadeOut(sec = 0.8) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(0, t, sec / 4);
    setTimeout(() => { this.stop(); this.apply(); }, sec * 1000);
  }

  degToMidi(deg, base) {
    const sc = this.cur.scale, n = sc.length;
    const o = Math.floor(deg / n), i = ((deg % n) + n) % n;
    return base + o * 12 + sc[i];
  }

  schedule() {
    const m = this.cur;
    if (!m || !this.ctx) return;
    const c = this.ctx;
    const sixteenth = 60 / m.bpm / 4;
    while (m.next < c.currentTime + 0.18) {
      const s = m.step;
      const bar = Math.floor(s / 16);
      const pos = s % 16;
      let t = m.next;
      if (pos % 2 === 1) t += sixteenth * m.st.swing;
      const chordDeg = m.prog[bar % m.prog.length];
      // pad: chord on every bar
      if (pos === 0) {
        for (const k of [0, 2, 4]) this.tone(m.padWave, NOTE(this.degToMidi(chordDeg + k, m.root)), t, sixteenth * 15, 0.035, 0.12, 0.4, this.verbIn, 1200);
      }
      // bass
      const bassBase = m.root - 12;
      if (m.st.walk) {
        if (pos % 4 === 0) this.tone(m.bassWave, NOTE(this.degToMidi(chordDeg + [0, 2, 4, 5][pos / 4], bassBase)), t, sixteenth * 3.4, 0.16, 0.005, 0.08, this.musicBus, 900);
      } else if (pos === 0 || pos === 8 || (pos === 6 && m.r() < 0.6) || (pos === 14 && m.r() < 0.4)) {
        const d = pos === 8 && m.r() < 0.5 ? chordDeg + 4 : chordDeg;
        this.tone(m.bassWave, NOTE(this.degToMidi(d, bassBase)), t, sixteenth * 2.6, 0.17, 0.005, 0.07, this.musicBus, 700);
      }
      // arpeggio
      if (m.st.arp && pos % 2 === 0) {
        const k = [0, 2, 4, 7, 4, 2, 0, 2][(pos / 2) % 8];
        this.tone('square', NOTE(this.degToMidi(chordDeg + k, m.root + 12)), t, sixteenth * 1.2, 0.025, 0.003, 0.04, this.verbIn, 2600);
      }
      // lead melody, eighth notes, phrase by form
      if (pos % 2 === 0) {
        const ph = m.form[Math.floor(bar / 2) % m.form.length] === 'A' ? m.A : m.B;
        const n = ph[((bar % 2) * 8 + pos / 2) % 16];
        if (n) {
          const midi = this.degToMidi(n.deg, m.root + 12);
          this.tone(m.leadWave, NOTE(midi), t, sixteenth * 2 * n.len * 0.9, 0.07, 0.01, 0.12, this.musicBus, 3200, true);
          this.tone(m.leadWave, NOTE(midi), t, sixteenth * 2 * n.len * 0.9, 0.025, 0.01, 0.2, this.verbIn, 2400);
        }
      }
      // drums
      if (m.drums) {
        const rows = m.drums.split('|');
        for (const row of rows) {
          const ch = row[pos];
          if (ch === 'k') this.kick(t);
          else if (ch === 's') this.snare(t);
          else if (ch === 'r') this.rim(t);
          else if (ch === 'h') this.hat(t, 0.03);
          else if (ch === 'o') this.hat(t, 0.12);
        }
      }
      m.step++;
      m.next += sixteenth;
    }
  }

  tone(type, freq, t, dur, vol, att, rel, dest, cutoff = 4000, vibrato = false) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (vibrato && dur > 0.25) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = 5.5;
      lg.gain.value = freq * 0.006;
      l.connect(lg).connect(o.frequency);
      l.start(t + 0.12); l.stop(t + dur + rel);
    }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + att);
    g.gain.setValueAtTime(vol, t + Math.max(att, dur - 0.02));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
    o.connect(f).connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + rel + 0.05);
  }

  kick(t) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g).connect(this.musicBus);
    o.start(t); o.stop(t + 0.3);
  }

  noise(t, dur, vol, type, freq, dest, q = 1) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
    return { f, g, s };
  }

  snare(t) { this.noise(t, 0.16, 0.22, 'bandpass', 1800, this.musicBus, 0.7); this.tone('triangle', 190, t, 0.03, 0.12, 0.001, 0.06, this.musicBus); }
  rim(t) { this.tone('square', 900, t, 0.01, 0.06, 0.001, 0.03, this.musicBus, 2500); }
  hat(t, d) { this.noise(t, d, 0.08, 'highpass', 7500, this.musicBus); }

  // --- sound effects ------------------------------------------------------------------------

  sfx(id) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime + 0.005, out = this.sfxBus;
    // avoid machine-gunning the same effect
    const now = performance.now();
    if (this.last[id] && now - this.last[id] < 45) return;
    this.last[id] = now;
    const sw = (type, f0, f1, dur, vol = 0.25, curve = 'exp') => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      else o.frequency.linearRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(out);
      o.start(t); o.stop(t + dur + 0.02);
      return o;
    };
    const at = (dt, fn) => setTimeout(fn, dt * 1000);
    const notes = (seq, type = 'square', step = 0.08, vol = 0.16) => seq.forEach((m, i) => this.tone(type, NOTE(m), t + i * step, step * 0.9, vol, 0.005, 0.08, out, 5000));
    const meow = (f = 1, dur = 0.42, vol = 0.22) => {
      // a formant-ish "mi-aa-ow": pitch rises then falls, through a moving band-pass
      const o = c.createOscillator(), g = c.createGain(), bp = c.createBiquadFilter();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(520 * f, t);
      o.frequency.linearRampToValueAtTime(820 * f, t + dur * 0.35);
      o.frequency.linearRampToValueAtTime(430 * f, t + dur);
      bp.type = 'bandpass'; bp.Q.value = 4;
      bp.frequency.setValueAtTime(900 * f, t);
      bp.frequency.linearRampToValueAtTime(1900 * f, t + dur * 0.4);
      bp.frequency.linearRampToValueAtTime(700 * f, t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(bp).connect(g).connect(out);
      o.start(t); o.stop(t + dur + 0.05);
    };
    const bark = (f = 1, vol = 0.3) => {
      sw('sawtooth', 320 * f, 140 * f, 0.13, vol * 0.7);
      this.noise(t, 0.12, vol * 0.6, 'bandpass', 900 * f, out, 1.5);
    };
    switch (id) {
      case 'goal': notes([76, 79, 84], 'square', 0.07, 0.14); break;
      case 'ding': notes([88, 93], 'triangle', 0.09, 0.18); break;
      case 'go': notes([72, 72, 84], 'square', 0.12, 0.16); break;
      case 'tick': sw('square', 1200, 1200, 0.05, 0.08); break;
      case 'win': notes([72, 76, 79, 84, 79, 84, 88], 'square', 0.1, 0.15); notes([60, 64, 67, 72, 67, 72, 76], 'triangle', 0.1, 0.14); break;
      case 'lose': notes([67, 66, 65, 64], 'triangle', 0.22, 0.18); sw('sawtooth', 200, 60, 1.0, 0.1); break;
      case 'hurt': sw('square', 700, 180, 0.22, 0.2); break;
      case 'hiss': this.noise(t, 0.6, 0.35, 'highpass', 3500, out); break;
      case 'spray': this.noise(t, 0.35, 0.25, 'bandpass', 5000, out, 0.8); break;
      case 'yowl': meow(1.35, 0.7, 0.3); break;
      case 'meow': meow(1 + Math.random() * 0.15); break;
      case 'mew': meow(1.7, 0.25, 0.16); break;
      case 'mrrp': sw('triangle', 300, 520, 0.14, 0.2); at(0.06, () => this.tone('triangle', 260, c.currentTime, 0.05, 0.1, 0.005, 0.05, out)); break;
      case 'purr': { const n = this.noise(t, 0.9, 0.3, 'lowpass', 220, out); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 24; lg.gain.value = 0.25; l.connect(lg).connect(n.g.gain); l.start(t); l.stop(t + 0.9); break; }
      case 'land': this.noise(t, 0.08, 0.2, 'lowpass', 400, out); break;
      case 'thud': sw('sine', 120, 50, 0.2, 0.4); break;
      case 'nope': sw('square', 220, 160, 0.15, 0.12); break;
      case 'pounce': sw('triangle', 300, 900, 0.16, 0.16); this.noise(t, 0.12, 0.08, 'highpass', 2000, out); break;
      case 'swish': this.noise(t, 0.18, 0.18, 'bandpass', 2400, out, 2); break;
      case 'zap': sw('sawtooth', 1600, 300, 0.12, 0.13); break;
      case 'squeak': sw('sine', 1800, 2600, 0.08, 0.18); at(0.09, () => sw('sine', 2000, 2800, 0.06, 0.14)); break;
      case 'sproing': { const o = sw('triangle', 200, 900, 0.35, 0.2, 'lin'); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 22; lg.gain.value = 80; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + 0.35); break; }
      case 'yelp': sw('sine', 900, 1500, 0.1, 0.2); at(0.1, () => sw('sine', 1400, 700, 0.12, 0.18)); break;
      case 'bark': bark(1); break;
      case 'woof': bark(0.7, 0.32); break;
      case 'bigbark': bark(0.5, 0.45); at(0.16, () => bark(0.45, 0.4)); break;
      case 'growl': { const n = this.noise(t, 0.8, 0.3, 'lowpass', 300, out); sw('sawtooth', 90, 70, 0.8, 0.12); n.f.Q.value = 6; break; }
      case 'pant': for (let i = 0; i < 4; i++) at(i * 0.16, () => this.noise(c.currentTime, 0.09, 0.12, 'bandpass', 1500, out, 1)); break;
      case 'trick': notes([79, 83, 86, 91], 'triangle', 0.06, 0.15); break;
      case 'applause': for (let i = 0; i < 26; i++) at(Math.random() * 1.1, () => this.noise(c.currentTime, 0.04, 0.12 + Math.random() * 0.08, 'bandpass', 1500 + Math.random() * 2000, out, 1.2)); break;
      case 'munch': for (let i = 0; i < 3; i++) at(i * 0.1, () => this.noise(c.currentTime, 0.06, 0.2, 'bandpass', 700, out, 2)); break;
      case 'splash': this.noise(t, 0.4, 0.3, 'bandpass', 1200, out, 0.6); sw('sine', 500, 1400, 0.2, 0.08); break;
      case 'shake': this.noise(t, 0.3, 0.12, 'bandpass', 4000, out, 3); break;
      case 'bonk': sw('sine', 400, 180, 0.14, 0.3); break;
      case 'crash': this.noise(t, 0.5, 0.35, 'highpass', 2500, out); for (let i = 0; i < 5; i++) at(0.02 + i * 0.05, () => sw('triangle', 2000 + Math.random() * 3000, 1500, 0.08, 0.08)); break;
      case 'honk': sw('square', 330, 320, 0.25, 0.15); sw('square', 415, 410, 0.25, 0.12); break;
      case 'rev': { const o = sw('sawtooth', 70, 220, 0.8, 0.14, 'lin'); break; }
      case 'clang': sw('square', 900, 860, 0.5, 0.14); sw('square', 1230, 1200, 0.45, 0.1); break;
      case 'phantom': notes([60, 63, 66, 69, 72], 'sine', 0.09, 0.14); break;
      case 'poof': this.noise(t, 0.25, 0.2, 'lowpass', 1200, out); break;
      case 'beam': sw('sawtooth', 300, 1200, 0.6, 0.12, 'lin'); break;
      case 'stomp': sw('sine', 90, 35, 0.35, 0.5); this.noise(t, 0.25, 0.25, 'lowpass', 300, out); break;
      case 'bosshit': sw('square', 500, 120, 0.2, 0.22); this.noise(t, 0.15, 0.2, 'bandpass', 1500, out); break;
      case 'bossdown': notes([72, 67, 64, 60, 55, 48], 'sawtooth', 0.11, 0.15); at(0.7, () => this.sfx('win')); break;
      case 'click': sw('triangle', 1200, 900, 0.04, 0.1); break;
      case 'select': notes([84, 91], 'triangle', 0.05, 0.12); break;
      case 'levelup': notes([72, 76, 79, 84, 88, 91, 96], 'triangle', 0.07, 0.15); break;
      default: sw('triangle', 600, 400, 0.08, 0.1);
    }
  }
}

export const audio = new Audio();
