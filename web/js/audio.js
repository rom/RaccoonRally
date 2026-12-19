// All sound is synthesised with the Web Audio API: no audio files.
// - sfx(name): short effects (jumps, chomps, barks, honks, crashes ...)
// - music.play(spec): a procedural sequencer. Every level gets its own tune
//   from a seed and a style (scale, tempo, instruments and groove depend on
//   the environment; bosses get their own darker, faster styles).

import { rng, clamp } from './util.js';

const STYLES = {
  menu: { bpm: 112, scale: [0, 2, 3, 5, 7, 9, 10], root: 50, lead: 'pizz', bass: 'walk', drums: 'brush', pad: 'organ', swing: 0.18, prog: [[0, 3, 4, 0], [0, 5, 3, 4]] },
  woods: { bpm: 96, scale: [0, 2, 4, 7, 9], root: 55, lead: 'flute', bass: 'soft', drums: 'light', pad: 'strings', swing: 0.1, prog: [[0, 3, 4, 0], [0, 5, 3, 4], [5, 3, 0, 4]] },
  backyard: { bpm: 118, scale: [0, 2, 4, 5, 7, 9, 11], root: 53, lead: 'uke', bass: 'bouncy', drums: 'pop', pad: 'organ', swing: 0.12, prog: [[0, 4, 5, 3], [0, 3, 0, 4], [3, 4, 0, 0]] },
  dump: { bpm: 100, scale: [0, 3, 5, 6, 7, 10], root: 45, lead: 'clav', bass: 'funk', drums: 'funk', pad: 'organ', swing: 0.2, prog: [[0, 0, 3, 0], [3, 3, 0, 4], [0, 5, 4, 0]] },
  suburbs: { bpm: 126, scale: [0, 2, 3, 5, 7, 9, 10], root: 48, lead: 'pizz', bass: 'walk', drums: 'brush', pad: 'strings', swing: 0.22, prog: [[0, 3, 0, 4], [5, 4, 0, 0], [0, 6, 5, 4]] },
  city: { bpm: 112, scale: [0, 2, 4, 5, 7, 9, 10], root: 46, lead: 'saw', bass: 'funk', drums: 'funk', pad: 'synth', swing: 0.08, prog: [[0, 6, 3, 4], [0, 0, 6, 3], [3, 4, 0, 6]] },
  parking: { bpm: 140, scale: [0, 1, 4, 5, 7, 8, 10], root: 47, lead: 'surf', bass: 'drive', drums: 'rock', pad: 'synth', swing: 0, prog: [[0, 0, 5, 4], [0, 1, 0, 4], [5, 4, 1, 0]] },
  school: { bpm: 132, scale: [0, 2, 4, 5, 7, 9, 11], root: 52, lead: 'chip', bass: 'chip', drums: 'chip', pad: 'chip', swing: 0, prog: [[0, 4, 5, 3], [0, 3, 4, 4], [5, 3, 0, 4]] },
  boss: { bpm: 150, scale: [0, 1, 3, 5, 7, 8, 10], root: 45, lead: 'saw', bass: 'drive', drums: 'rock', pad: 'synth', swing: 0, prog: [[0, 1, 0, 6], [0, 5, 1, 0], [5, 6, 0, 0]] },
  mega: { bpm: 160, scale: [0, 2, 3, 5, 7, 8, 11], root: 43, lead: 'saw', bass: 'drive', drums: 'rock', pad: 'strings', swing: 0, prog: [[0, 5, 3, 4], [0, 6, 5, 4], [3, 4, 0, 0]] },
  victory: { bpm: 128, scale: [0, 2, 4, 5, 7, 9, 11], root: 55, lead: 'chip', bass: 'bouncy', drums: 'pop', pad: 'organ', swing: 0.1, prog: [[0, 3, 4, 0]] },
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.musicVol = 0.7;
    this.sfxVol = 0.8;
    this.track = null;
    this.engine = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createDynamicsCompressor();
      this.master.threshold.value = -14; this.master.ratio.value = 4;
      this.master.connect(c.destination);
      this.musicGain = c.createGain(); this.musicGain.connect(this.master);
      this.sfxGain = c.createGain(); this.sfxGain.connect(this.master);
      // shared reverb for a little room
      this.verb = c.createConvolver();
      const len = c.sampleRate * 1.6, buf = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      this.verb.buffer = buf;
      this.verbGain = c.createGain(); this.verbGain.gain.value = 0.18;
      this.verb.connect(this.verbGain); this.verbGain.connect(this.master);
      const nl = c.sampleRate, nb = c.createBuffer(1, nl, c.sampleRate), nd = nb.getChannelData(0);
      for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
      this.noiseBuf = nb;
      this.setVolumes(this.musicVol, this.sfxVol);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolumes(m, s) {
    this.musicVol = m; this.sfxVol = s;
    if (!this.ctx) return;
    this.musicGain.gain.value = m * m * 0.55;
    this.sfxGain.gain.value = s * s;
  }

  // ---- primitives ----------------------------------------------------------
  osc(type, f, t0, dur, vol, out, o = {}) {
    const c = this.ctx;
    const g = c.createGain();
    const os = c.createOscillator();
    os.type = type;
    os.frequency.setValueAtTime(f, t0);
    if (o.to) os.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + (o.glide || dur));
    if (o.detune) os.detune.value = o.detune;
    let node = os;
    if (o.lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(o.lp, t0); if (o.lpTo) fl.frequency.exponentialRampToValueAtTime(o.lpTo, t0 + dur); fl.Q.value = o.q || 1; node.connect(fl); node = fl; }
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.value = f * 0.012; l.connect(lg); lg.connect(os.frequency); l.start(t0); l.stop(t0 + dur + 0.1); }
    node.connect(g);
    g.connect(out);
    if (o.verb) g.connect(this.verb);
    const a = o.a ?? 0.005, r = o.r ?? dur * 0.8;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + a);
    if (o.sustain) { g.gain.setValueAtTime(vol, t0 + dur - r); }
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    os.start(t0); os.stop(t0 + dur + 0.05);
    return os;
  }

  noise(t0, dur, vol, out, o = {}) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.f || 1000, t0);
    if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t0 + dur);
    f.Q.value = o.q || 1;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (o.a || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(out);
    if (o.verb) g.connect(this.verb);
    src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  }

  // ---- sound effects -------------------------------------------------------
  sfx(name, o = {}) {
    if (!this.ctx || this.sfxVol <= 0) return;
    const c = this.ctx, t = c.currentTime + 0.005, out = this.sfxGain;
    const p = o.pitch || 1;
    switch (name) {
      case 'jump': this.osc('square', 300 * p, t, 0.16, 0.12, out, { to: 700 * p, lp: 2400 }); break;
      case 'land': this.noise(t, 0.08, 0.15, out, { f: 300, type: 'lowpass' }); break;
      case 'pickup': [0, 0.06, 0.12].forEach((d, i) => this.osc('triangle', [880, 1175, 1568][i] * p, t + d, 0.14, 0.16, out, { verb: true })); break;
      case 'chomp': for (let i = 0; i < 3; i++) this.noise(t + i * 0.07, 0.06, 0.25, out, { f: 900 + i * 200, q: 3 }); break;
      case 'coin': this.osc('square', 988, t, 0.08, 0.1, out); this.osc('square', 1319, t + 0.07, 0.25, 0.1, out); break;
      case 'whoosh': this.noise(t, 0.22, 0.2, out, { f: 600, fTo: 3000, q: 2 }); break;
      case 'punch': this.osc('sine', 160, t, 0.12, 0.5, out, { to: 50 }); this.noise(t, 0.06, 0.3, out, { f: 1800, q: 1 }); break;
      case 'hit': this.osc('square', 220, t, 0.15, 0.25, out, { to: 80, lp: 1500 }); this.noise(t, 0.1, 0.25, out, { f: 2500 }); break;
      case 'hurt': this.osc('sawtooth', 900 * p, t, 0.25, 0.15, out, { to: 300 * p, lp: 3000 }); break;
      case 'chitter': for (let i = 0; i < 5; i++) this.osc('square', (1200 + Math.random() * 600) * p, t + i * 0.045, 0.04, 0.07, out, { to: 900 * p, lp: 3500 }); break;
      case 'bark': for (let i = 0; i < (o.n || 2); i++) { this.osc('sawtooth', 320 * p, t + i * 0.18, 0.13, 0.25, out, { to: 160 * p, lp: 1200, q: 4 }); this.noise(t + i * 0.18, 0.1, 0.2, out, { f: 700 }); } break;
      case 'meow': this.osc('sawtooth', 600, t, 0.45, 0.13, out, { to: 900, glide: 0.2, lp: 1800, q: 6, vib: 6 }); break;
      case 'hiss': this.noise(t, 0.6, 0.18, out, { f: 5000, type: 'highpass' }); break;
      case 'honk': this.osc('sawtooth', 300 * p, t, 0.32, 0.2, out, { lp: 1100, q: 6 }); this.osc('sawtooth', 378 * p, t, 0.32, 0.15, out, { lp: 1100, q: 6 }); break;
      case 'goose': this.osc('square', 520, t, 0.22, 0.14, out, { to: 380, lp: 1400, q: 8 }); break;
      case 'crash': this.noise(t, 0.6, 0.45, out, { f: 1200, fTo: 200, q: 0.6, verb: true }); this.osc('sine', 90, t, 0.4, 0.4, out, { to: 40 }); break;
      case 'clang': [523, 1180, 1990, 2730].forEach((f) => this.osc('sine', f * p, t, 0.6, 0.12, out, { verb: true })); this.noise(t, 0.05, 0.3, out, { f: 3000 }); break;
      case 'scream': this.osc('sawtooth', 700, t, 0.7, 0.14, out, { to: 1100, glide: 0.3, lp: 2200, q: 5, vib: 9 }); break;
      case 'alarm': for (let i = 0; i < 3; i++) { this.osc('square', 880, t + i * 0.25, 0.12, 0.1, out); this.osc('square', 660, t + i * 0.25 + 0.12, 0.12, 0.1, out); } break;
      case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.osc('square', f, t + i * 0.1, i === 5 ? 0.5 : 0.12, 0.12, out, { lp: 4000, verb: true })); break;
      case 'lose': [392, 370, 349, 330].forEach((f, i) => this.osc('triangle', f, t + i * 0.22, 0.3, 0.2, out, { vib: i === 3 ? 7 : 0 })); break;
      case 'levelup': [523, 659, 784, 988, 1175, 1568].forEach((f, i) => this.osc('triangle', f, t + i * 0.06, 0.25, 0.14, out, { verb: true })); break;
      case 'click': this.osc('square', 1400, t, 0.03, 0.06, out); break;
      case 'select': this.osc('triangle', 660, t, 0.08, 0.12, out); this.osc('triangle', 990, t + 0.05, 0.12, 0.12, out); break;
      case 'back': this.osc('triangle', 660, t, 0.08, 0.12, out); this.osc('triangle', 440, t + 0.05, 0.12, 0.12, out); break;
      case 'roar': this.osc('sawtooth', 110, t, 1.0, 0.35, out, { to: 60, lp: 700, q: 3, vib: 14 }); this.noise(t, 0.9, 0.25, out, { f: 400, q: 0.7 }); break;
      case 'wiggle': this.osc('triangle', 300 + Math.random() * 200, t, 0.07, 0.12, out, { to: 500 }); break;
      case 'pop': this.osc('sine', 600, t, 0.08, 0.3, out, { to: 1400 }); break;
      case 'splash': this.noise(t, 0.4, 0.3, out, { f: 2500, fTo: 600, q: 0.8 }); break;
      case 'door': this.osc('sawtooth', 120, t, 0.35, 0.12, out, { to: 90, lp: 600, q: 8 }); this.noise(t + 0.3, 0.1, 0.3, out, { f: 300 }); break;
      case 'unlock': this.osc('square', 1500, t, 0.03, 0.1, out); this.osc('square', 1200, t + 0.08, 0.04, 0.1, out); this.osc('triangle', 880, t + 0.15, 0.3, 0.12, out, { verb: true }); break;
      case 'tick': this.osc('sine', 1000, t, 0.06, 0.2, out); break;
      case 'go': this.osc('square', 1046, t, 0.35, 0.15, out, { lp: 3000 }); break;
      case 'boing': this.osc('sine', 200, t, 0.35, 0.3, out, { to: 600, vib: 12 }); break;
      case 'explode': this.noise(t, 1.2, 0.6, out, { f: 800, fTo: 60, type: 'lowpass', verb: true }); this.osc('sine', 70, t, 0.8, 0.5, out, { to: 30 }); break;
      case 'note': this.osc('triangle', o.f || 440, t, 0.25, 0.18, out, { verb: true }); break;
      case 'miss': this.osc('sawtooth', 140, t, 0.18, 0.15, out, { lp: 600 }); break;
      case 'vacuum': this.noise(t, 1.0, 0.25, out, { f: 400, fTo: 2400, q: 1.5 }); break;
      default: break;
    }
  }

  // continuous engine drone for vehicles
  engineStart(kind = 'car') {
    if (!this.ctx || this.engine) return;
    const c = this.ctx;
    const o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o1.type = 'sawtooth'; o2.type = 'square';
    f.type = 'lowpass'; f.frequency.value = kind === 'foot' ? 200 : 700;
    g.gain.value = kind === 'foot' ? 0 : 0.06;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.sfxGain);
    o1.start(); o2.start();
    this.engine = { o1, o2, g, f, kind };
  }
  engineSet(rpm) {
    if (!this.engine) return;
    const base = { mower: 55, cart: 0, golf: 70, icecream: 45, car: 50, foot: 0 }[this.engine.kind] ?? 50;
    const now = this.ctx.currentTime;
    this.engine.o1.frequency.setTargetAtTime(base + rpm * 90, now, 0.05);
    this.engine.o2.frequency.setTargetAtTime((base + rpm * 90) * 0.5, now, 0.05);
    this.engine.g.gain.setTargetAtTime(base ? 0.04 + rpm * 0.05 : 0, now, 0.1);
  }
  engineStop() {
    if (!this.engine) return;
    try { this.engine.o1.stop(); this.engine.o2.stop(); } catch (e) { /* stopped */ }
    this.engine = null;
  }

  // ---- music ---------------------------------------------------------------
  playMusic(spec) {
    if (!this.ctx) { this.pending = spec; return; }
    const key = JSON.stringify(spec);
    if (this.track && this.track.key === key) return;
    this.stopMusic();
    this.track = new Track(this, spec, key);
  }
  stopMusic() { if (this.track) { this.track.stop(); this.track = null; } }
  resumePending() { if (this.pending) { const s = this.pending; this.pending = null; this.playMusic(s); } }
}

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

class Track {
  constructor(eng, spec, key) {
    this.eng = eng;
    this.key = key;
    let st = STYLES[spec.style] || STYLES.menu;
    this.st = st;
    const r = rng(spec.seed || 1);
    this.r = r;
    this.bpm = spec.exact && spec.bpm ? spec.bpm : (spec.bpm || st.bpm) * (0.95 + r() * 0.1);
    if (spec.exact) this.st = st = { ...st, swing: 0 };
    this.step = 60 / this.bpm / 4;
    this.root = st.root + r.int(-2, 2);
    this.scale = st.scale;
    // chord progression sections: A A B A
    const pa = r.pick(st.prog), pb = r.pick(st.prog);
    this.form = [pa, pa, pb, pa];
    // a melodic motif: 16 steps of (degree or null)
    this.motif = this.makeMotif(r, 16);
    this.motifB = this.makeMotif(r, 16);
    this.bassPat = this.makeBass(r);
    this.drumPat = this.makeDrums(st.drums, r);
    this.out = eng.ctx.createGain();
    this.out.gain.value = 1;
    this.out.connect(eng.musicGain);
    this.pos = 0;
    this.next = eng.ctx.currentTime + 0.1;
    this.t0 = this.next; // song clock origin (beats land on t0 + n * 4 * step)
    this.timer = setInterval(() => this.pump(), 30);
    this.intensity = spec.intensity || 1;
  }
  makeMotif(r, n) {
    const m = [];
    let d = r.int(0, 4);
    for (let i = 0; i < n; i++) {
      const strong = i % 4 === 0;
      if (r() < (strong ? 0.85 : 0.45)) { d += r.pick([-2, -1, -1, 1, 1, 2, 0, 3, -3]); d = clamp(d, -2, 9); m.push({ d, len: r.pick([1, 1, 2, 2, 3]) }); }
      else m.push(null);
    }
    return m;
  }
  makeBass(r) {
    const pats = [[0, null, null, 0, null, null, 4, null, 0, null, null, 0, null, 2, 4, null], [0, null, 0, null, 4, null, 0, null, 0, null, 0, null, 5, null, 4, null], [0, 0, null, 0, null, 0, 4, null, 0, 0, null, 0, 6, null, 4, 2], [0, null, 2, null, 4, null, 5, null, 0, null, 2, null, 4, null, 2, null]];
    return r.pick(pats);
  }
  makeDrums(kind, r) {
    const P = (s) => s.split('').map((ch) => ch === 'x');
    const base = {
      light: { k: 'x.......x.......', s: '........x.......', h: '..x...x...x...x.' },
      pop: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      funk: { k: 'x..x..x...x..x..', s: '....x..x....x...', h: 'xxxxxxxxxxxxxxxx' },
      brush: { k: 'x.......x.......', s: '....x.......x..x', h: 'x..xx..xx..xx..x' },
      rock: { k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      chip: { k: 'x...x...x...x...', s: '....x.......x.x.', h: '..x...x...x...x.' },
    }[kind] || { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' };
    void r;
    return { k: P(base.k), s: P(base.s), h: P(base.h) };
  }
  stop() {
    clearInterval(this.timer);
    const g = this.out.gain, now = this.eng.ctx.currentTime;
    g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + 0.4);
    setTimeout(() => this.out.disconnect(), 600);
  }
  noteOf(deg, chordRoot, oct = 0) {
    const sc = this.scale, n = sc.length;
    const k = deg + chordRoot;
    const o = Math.floor(k / n);
    return this.root + sc[((k % n) + n) % n] + 12 * (o + oct);
  }
  pump() {
    const c = this.eng.ctx;
    while (this.next < c.currentTime + 0.15) {
      this.play(this.pos, this.next);
      const swing = this.pos % 2 === 0 ? this.st.swing : -this.st.swing;
      this.next += this.step * (1 + swing);
      this.pos++;
    }
  }
  play(pos, t) {
    const E = this.eng, out = this.out, st = this.st;
    const s16 = pos % 16, bar = Math.floor(pos / 16), sec = Math.floor(bar / 4) % 4;
    const prog = this.form[sec];
    const chord = prog[bar % 4];
    const dur = this.step;
    // drums
    const D = this.drumPat;
    if (D.k[s16]) { if (st.drums === 'chip') E.osc('square', 120, t, 0.1, 0.35, out, { to: 40 }); else E.osc('sine', 140, t, 0.22, 0.75, out, { to: 42, glide: 0.12 }); }
    if (D.s[s16]) { if (st.drums === 'brush') E.noise(t, 0.16, 0.18, out, { f: 3500, q: 0.6 }); else { E.noise(t, 0.14, 0.32, out, { f: 1800, q: 0.8 }); E.osc('triangle', 200, t, 0.08, 0.2, out, { to: 150 }); } }
    if (D.h[s16]) E.noise(t, st.drums === 'funk' ? 0.03 : 0.05, s16 % 4 === 2 ? 0.12 : 0.07, out, { f: 9000, type: 'highpass' });
    if (bar % 8 === 7 && s16 >= 12) E.noise(t, 0.08, 0.2, out, { f: 1200 + s16 * 200, q: 1 });
    // bass
    const bd = this.bassPat[s16];
    if (bd != null) {
      const m = this.noteOf(bd, chord, -2);
      const f = mtof(m);
      switch (st.bass) {
        case 'funk': E.osc('sawtooth', f, t, dur * 1.6, 0.32, out, { lp: 500, lpTo: 180, q: 6 }); break;
        case 'walk': E.osc('triangle', f, t, dur * 2.2, 0.38, out); break;
        case 'drive': E.osc('sawtooth', f, t, dur * 1.1, 0.26, out, { lp: 700, q: 2 }); break;
        case 'chip': E.osc('triangle', f, t, dur * 1.4, 0.38, out); break;
        case 'bouncy': E.osc('square', f, t, dur * 1.2, 0.18, out, { lp: 600 }); break;
        default: E.osc('sine', f, t, dur * 2, 0.4, out);
      }
    }
    // pad / chords on the bar
    if (s16 === 0 || (st.pad === 'chip' && s16 % 4 === 0)) {
      const notes = [0, 2, 4].map((d) => mtof(this.noteOf(d, chord, 0)));
      const L = st.pad === 'chip' ? dur * 3 : dur * 15;
      for (const f of notes) {
        if (st.pad === 'strings') E.osc('sawtooth', f, t, L, 0.035, out, { lp: 1200, a: 0.3, r: 0.5, sustain: true, detune: 6, verb: true });
        else if (st.pad === 'organ') E.osc('sine', f, t, L, 0.05, out, { a: 0.02, sustain: true, r: 0.2 });
        else if (st.pad === 'synth') E.osc('square', f, t, L, 0.025, out, { lp: 900, a: 0.05, sustain: true, r: 0.3, verb: true });
        else E.osc('square', f * 2, t, L, 0.03, out, { lp: 3000 });
      }
    }
    // arpeggio for intense styles
    if ((st.lead === 'saw' || st.lead === 'chip') && s16 % 2 === 1) {
      const f = mtof(this.noteOf([0, 2, 4, 7][(s16 >> 1) % 4], chord, 1));
      E.osc('square', f, t, dur * 0.9, 0.025, out, { lp: 2500 });
    }
    // melody (rests on the B section's last bar for breathing room)
    const motif = sec === 2 ? this.motifB : this.motif;
    const m = motif[s16];
    if (m && !(sec === 3 && bar % 4 === 3 && s16 > 8)) {
      const note = this.noteOf(m.d + (bar % 2 === 1 && sec !== 2 ? (m.d > 4 ? -1 : 1) : 0), chord, 1);
      const f = mtof(note), L = dur * m.len;
      switch (st.lead) {
        case 'flute': E.osc('sine', f, t, L * 1.3, 0.13, out, { vib: 5.5, a: 0.03, verb: true }); E.osc('triangle', f * 2, t, L, 0.02, out); break;
        case 'uke': E.osc('triangle', f, t, L * 1.2, 0.18, out, { lp: 2600 }); E.osc('square', f, t, 0.05, 0.05, out, { lp: 3000 }); break;
        case 'clav': E.osc('square', f, t, L, 0.09, out, { lp: 2200, lpTo: 600, q: 5 }); break;
        case 'pizz': E.osc('triangle', f, t, Math.min(L, dur * 1.2), 0.2, out, { verb: true }); break;
        case 'saw': E.osc('sawtooth', f, t, L, 0.07, out, { lp: 2600, detune: 8, verb: true }); E.osc('sawtooth', f, t, L, 0.05, out, { lp: 2600, detune: -8 }); break;
        case 'surf': E.osc('sawtooth', f, t, L, 0.08, out, { lp: 1800, vib: 7, verb: true }); break;
        case 'chip': E.osc('square', f, t, L, 0.07, out, { lp: 5000 }); break;
        default: E.osc('triangle', f, t, L, 0.15, out);
      }
    }
  }
}

export function musicFor(level, env, kind = 'level') {
  if (kind === 'menu') return { style: 'menu', seed: 7 };
  if (kind === 'victory') return { style: 'victory', seed: level || 3 };
  if (level === 40) return { style: 'mega', seed: 4040 };
  if (level && level % 10 === 0) return { style: 'boss', seed: level * 101 };
  return { style: env || 'woods', seed: level * 7919 + 13 };
}

export const audio = new AudioEngine();
