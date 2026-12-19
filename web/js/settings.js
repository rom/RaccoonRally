// Player settings, kept in localStorage: language, view (2D/3D), theme,
// colours, quality, sound, touch controls and keyboard bindings.

const KEY = 'lasercats.settings.v1';

export const ACTIONS = ['up', 'down', 'left', 'right', 'pounce', 'sprint', 'trick', 'meow', 'pause', 'view'];

export const DEFAULT_KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  pounce: ['Space', 'KeyJ'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  trick: ['KeyE', 'KeyK'],
  meow: ['KeyQ', 'KeyL'],
  pause: ['KeyP', 'Escape'],
  view: ['KeyV'],
};

export const DEFAULTS = {
  lang: '',
  view: '2d',
  theme: 'classic',
  accent: '',
  hud: '',
  quality: 'high',
  reduceMotion: false,
  shake: true,
  fps: false,
  touch: 'auto',
  demoIdle: -1, // -1: use the server's value
  master: 80,
  music: 60,
  sfx: 80,
  mute: false,
  name: '',
  breed: 'ginger',
  collar: '#e63946',
  hat: 'none',
  difficulty: '',
  keys: DEFAULT_KEYS,
};

export const QUALITY = { low: 0.6, medium: 0.85, high: 1, ultra: 1.5 };
export const COLLARS = ['#e63946', '#2a9df4', '#43aa8b', '#f9c74f', '#9b5de5', '#ff70a6', '#f3722c', '#222222'];
export const HATS = ['none', 'bow', 'party', 'bandana', 'shades', 'crown'];

let stored = {};
let state = load();
const listeners = new Set();

function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { s = {}; }
  stored = s;
  const out = { ...DEFAULTS, ...s };
  out.keys = { ...DEFAULT_KEYS, ...(s.keys || {}) };
  return out;
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ }
}

export function get(k) { return k ? state[k] : state; }

/** True when the player has chosen this setting (not just the default). */
export function isSet(k) { return Object.prototype.hasOwnProperty.call(stored, k); }

export function set(k, v) {
  state[k] = v;
  stored[k] = v;
  save();
  listeners.forEach((fn) => fn(k, v));
}

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function reset() {
  const keep = { name: state.name, breed: state.breed, lang: state.lang };
  state = { ...DEFAULTS, ...keep, keys: { ...DEFAULT_KEYS } };
  save();
  listeners.forEach((fn) => fn('*', null));
}

/** Which action a key code is bound to, or null. */
export function actionFor(code) {
  for (const a of ACTIONS) if ((state.keys[a] || []).includes(code)) return a;
  return null;
}

/** Bind a key to an action (slot 0 or 1); the key leaves any other action. */
export function bindKey(action, slot, code) {
  const keys = {};
  for (const a of ACTIONS) keys[a] = (state.keys[a] || []).filter((c) => c !== code);
  const list = [...(keys[action] || [])];
  list[slot] = code;
  keys[action] = list.filter(Boolean);
  set('keys', keys);
}

/** A short readable label for a key code. */
export function keyLabel(code) {
  if (!code) return '—';
  const map = { Space: '␣ Space', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Enter: 'Enter', AltLeft: 'Alt', Tab: 'Tab' };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}
