// Persistent settings, the player profile and the current run (career).
// Everything is stored in localStorage; nothing about the player leaves the
// browser except a name and score when a run ends.

export const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'attack', 'special', 'interact', 'pause'];

export const DEFAULT_KEYS = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  jump: ['Space'], attack: ['KeyJ', 'KeyZ'], special: ['KeyK', 'KeyX'], interact: ['KeyE', 'KeyC'], pause: ['Escape', 'KeyP'],
};

export const THEMES = ['classic', 'night', 'neon', 'forest', 'high-contrast'];

const DEFAULTS = {
  lang: null, difficulty: null, music: null, sfx: null, theme: null, accent: '',
  quality: 'auto', shake: true, fps: false, touch: 'auto', subtitles: true, reducedFlashes: false,
  keys: null, playerName: '',
};

function load(key, def) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? { ...def, ...v } : { ...def }; } catch (e) { return { ...def }; }
}
function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* private mode */ } }

export const store = {
  settings: null,
  profile: null,
  init(server) {
    const s = load('rr.settings', DEFAULTS);
    if (!s.lang) s.lang = (navigator.language || '').toLowerCase().startsWith('sv') ? 'sv' : (server.defaultLanguage || 'en');
    if (!s.difficulty) s.difficulty = server.defaultDifficulty || 'normal';
    if (s.music == null) s.music = (server.musicVolume ?? 70) / 100;
    if (s.sfx == null) s.sfx = (server.sfxVolume ?? 80) / 100;
    if (!s.theme) s.theme = server.theme || 'classic';
    const keys = {};
    for (const a of ACTIONS) keys[a] = Array.isArray(s.keys?.[a]) && s.keys[a].length ? s.keys[a].slice(0, 2) : DEFAULT_KEYS[a].slice();
    s.keys = keys;
    this.settings = s;
    this.profile = load('rr.profile', { raccoon: 'rocco', unlocked: 1, best: {}, wins: 0, seenIntro: false });
  },
  saveSettings() { save('rr.settings', this.settings); },
  saveProfile() { save('rr.profile', this.profile); },
  resetKeys() { for (const a of ACTIONS) this.settings.keys[a] = DEFAULT_KEYS[a].slice(); this.saveSettings(); },
  resetProgress() { this.profile = { raccoon: this.profile.raccoon, unlocked: 1, best: {}, wins: 0, seenIntro: true }; this.saveProfile(); localStorage.removeItem('rr.run'); },
  loadRun() { try { const r = JSON.parse(localStorage.getItem('rr.run')); return r && r.level ? r : null; } catch (e) { return null; } },
  saveRun(r) { if (r) save('rr.run', r); else localStorage.removeItem('rr.run'); },
};

export function keyLabel(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', Escape: 'Esc', Enter: 'Enter', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', Tab: 'Tab', Backspace: '⌫' };
  return map[code] || code;
}
