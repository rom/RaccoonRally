// Input: rebindable keyboard, gamepads and touch controls, all turned into
// one state the game reads every frame: a movement vector and buttons.
// Menus get arrow / D-pad / stick navigation between buttons.

import { actionFor } from './settings.js';

const held = new Set();
let handler = () => {};
let capture = null; // key binder: the next key goes here

export const touch = { x: 0, y: 0, pounce: false, sprint: false, trick: false, meow: false };
export const pad = { x: 0, y: 0, active: false, pounce: false, sprint: false, trick: false, meow: false };

export function onAction(fn) { handler = fn; }
export function captureNextKey(fn) { capture = fn; }
export function isHeld(action) { return held.has(action); }

window.addEventListener('keydown', (e) => {
  if (capture) {
    e.preventDefault();
    const fn = capture;
    capture = null;
    fn(e.code);
    return;
  }
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) {
    if (e.code === 'Escape') t.blur();
    return;
  }
  const a = actionFor(e.code);
  if (a) {
    if (['up', 'down', 'left', 'right', 'pounce', 'sprint'].includes(a) || e.code === 'Space') e.preventDefault();
    if (!e.repeat) { held.add(a); handler(a, true, e); }
  } else if (!e.repeat) {
    handler('key:' + e.code, true, e);
  }
});
window.addEventListener('keyup', (e) => {
  const a = actionFor(e.code);
  if (a) { held.delete(a); handler(a, false, e); }
});
window.addEventListener('blur', () => held.clear());

/** The game input for this frame, from every source. */
export function gameInput() {
  let mx = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0) + touch.x + pad.x;
  let my = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0) + touch.y + pad.y;
  const l = Math.hypot(mx, my);
  if (l > 1) { mx /= l; my /= l; }
  return {
    mx, my,
    pounce: held.has('pounce') || touch.pounce || pad.pounce,
    sprint: held.has('sprint') || touch.sprint || pad.sprint,
    trick: held.has('trick') || touch.trick || pad.trick,
    meow: held.has('meow') || touch.meow || pad.meow,
  };
}

// --- gamepad -------------------------------------------------------------------

const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
const padPrev = {};

/** Poll gamepads once per frame; emits actions on button edges. */
export function pollPads() {
  pad.x = 0; pad.y = 0;
  pad.pounce = pad.sprint = pad.trick = pad.meow = false;
  if (!navigator.getGamepads) return;
  const now = {};
  for (const gp of navigator.getGamepads()) {
    if (!gp || !gp.connected) continue;
    pad.active = true;
    const b = (i) => gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5);
    for (const [k, i] of Object.entries(PAD)) if (b(i)) now[k] = true;
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (Math.hypot(ax, ay) > 0.22) { pad.x = ax; pad.y = ay; }
    if (now.left) pad.x = -1;
    if (now.right) pad.x = 1;
    if (now.up) pad.y = -1;
    if (now.down) pad.y = 1;
  }
  pad.pounce = !!now.a;
  pad.sprint = !!(now.b || now.rt || now.rb);
  pad.trick = !!now.x;
  pad.meow = !!now.y;
  const edge = (k) => now[k] && !padPrev[k];
  const map = { a: 'pad:a', b: 'pad:b', start: 'pause', back: 'pad:back', lb: 'view', up: 'pad:up', down: 'pad:down', left: 'pad:left', right: 'pad:right' };
  for (const k of Object.keys(map)) if (edge(k)) handler(map[k], true, null);
  const dir = pad.y < -0.6 ? 'up' : pad.y > 0.6 ? 'down' : pad.x < -0.6 ? 'left' : pad.x > 0.6 ? 'right' : null;
  const t = performance.now();
  if (dir && !['up', 'down', 'left', 'right'].some((d) => now[d])) {
    if (padPrev.stick !== dir || t - (padPrev.stickT || 0) > 280) {
      handler('stick:' + dir, true, null);
      padPrev.stickT = t;
    }
  }
  padPrev.stick = dir;
  for (const k of Object.keys(PAD)) padPrev[k] = !!now[k];
}

// --- touch controls ----------------------------------------------------------------

/** Wire the on-screen joystick and buttons (elements in index.html). */
export function setupTouch(root) {
  const stick = root.querySelector('.stick');
  const knob = root.querySelector('.stick-knob');
  let id = null, cx = 0, cy = 0, R = 60;
  const move = (x, y) => {
    let dx = x - cx, dy = y - cy;
    const l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    touch.x = Math.abs(dx) > 6 ? dx / R : 0;
    touch.y = Math.abs(dy) > 6 ? dy / R : 0;
    touch.sprint = l > R * 0.98 && stick.classList.contains('sprinty');
  };
  stick.addEventListener('pointerdown', (e) => {
    id = e.pointerId;
    stick.setPointerCapture(id);
    const r = stick.getBoundingClientRect();
    cx = r.left + r.width / 2; cy = r.top + r.height / 2; R = r.width * 0.38;
    move(e.clientX, e.clientY);
    e.preventDefault();
  });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e.clientX, e.clientY); });
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null; touch.x = touch.y = 0; touch.sprint = false;
    knob.style.transform = '';
  };
  stick.addEventListener('pointerup', end);
  stick.addEventListener('pointercancel', end);
  root.querySelectorAll('[data-touch]').forEach((b) => {
    const k = b.dataset.touch;
    const on = (e) => { touch[k] = true; b.classList.add('down'); e.preventDefault(); };
    const off = () => { touch[k] = false; b.classList.remove('down'); };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('pointerleave', off);
  });
}

export function hasTouch() {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches;
}

// --- spatial navigation between visible buttons -----------------------------------

export function focusables(root) {
  return [...root.querySelectorAll('button, input, select, [tabindex="0"]')].filter((el) => !el.disabled && el.offsetParent !== null && !el.closest('[hidden]'));
}

/** Move focus in a direction to the nearest control in that direction. */
export function navigate(root, dir) {
  const els = focusables(root);
  if (!els.length) return;
  const cur = document.activeElement;
  if (!els.includes(cur)) { els[0].focus(); return; }
  const r0 = cur.getBoundingClientRect();
  const cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
  let best = null, bd = Infinity;
  for (const el of els) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const dx = x - cx, dy = y - cy;
    const ok = dir === 'up' ? dy < -4 : dir === 'down' ? dy > 4 : dir === 'left' ? dx < -4 : dx > 4;
    if (!ok) continue;
    const main = dir === 'up' || dir === 'down' ? Math.abs(dy) : Math.abs(dx);
    const cross = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    const d = main + cross * 2.2;
    if (d < bd) { bd = d; best = el; }
  }
  if (best) best.focus();
}
