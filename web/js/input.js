// Unified input: rebindable keyboard, touch (virtual stick + buttons) and
// gamepads (standard mapping). Engines poll input.down(a) / input.pressed(a)
// and read input.axisX / axisY (-1..1).

import { ACTIONS, store } from './settings.js';

const PAD = { jump: [0], attack: [2], special: [1], interact: [3], pause: [9], up: [12], down: [13], left: [14], right: [15] };

class Input {
  constructor() {
    this.keys = new Set();
    this.tapped = new Set(); // keys pressed since the last poll (survives a same-frame keyup)
    this.prev = {};
    this.cur = {};
    this.touch = {};
    this.stick = { x: 0, y: 0, id: null };
    this.axisX = 0; this.axisY = 0;
    this.anyPressed = false;
    this.lastDevice = 'keyboard';
    this.capture = null; // for key rebinding
    this.listeners = [];
  }

  attach() {
    window.addEventListener('keydown', (e) => {
      if (this.capture) { e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(e.code); return; }
      this.lastDevice = 'keyboard';
      if (this.isGameKey(e.code) && !(e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat) this.tapped.add(e.code);
      this.anyKey = true;
      for (const l of this.listeners) l(e);
    }, true);
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); this.touch = {}; });
    // touch buttons
    const tb = document.querySelectorAll('#touch [data-act]');
    tb.forEach((b) => {
      const act = b.dataset.act;
      const on = (e) => { e.preventDefault(); this.touch[act] = true; b.classList.add('down'); this.lastDevice = 'touch'; this.anyKey = true; };
      const off = (e) => { e.preventDefault(); this.touch[act] = false; b.classList.remove('down'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
    });
    const stick = document.getElementById('stick'), knob = document.getElementById('stick-knob');
    if (stick) {
      const move = (e) => {
        const r = stick.getBoundingClientRect();
        let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
        this.stick.x = x; this.stick.y = y;
        knob.style.transform = `translate(${x * 60}%, ${y * 60}%)`;
      };
      stick.addEventListener('pointerdown', (e) => { e.preventDefault(); stick.setPointerCapture(e.pointerId); this.stick.id = e.pointerId; this.lastDevice = 'touch'; move(e); });
      stick.addEventListener('pointermove', (e) => { if (this.stick.id === e.pointerId) move(e); });
      const end = (e) => { if (this.stick.id === e.pointerId) { this.stick = { x: 0, y: 0, id: null }; knob.style.transform = ''; } };
      stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    }
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.lastDevice = 'touch'; });
  }

  onKey(f) { this.listeners.push(f); }
  isGameKey(code) {
    const k = store.settings.keys;
    for (const a of ACTIONS) if (k[a].includes(code)) return true;
    return code === 'Space' || code.startsWith('Arrow');
  }

  poll() {
    this.prev = this.cur;
    const cur = {};
    const k = store.settings.keys;
    let pads = [];
    try { pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []; } catch (e) { pads = []; }
    let gx = 0, gy = 0;
    for (const a of ACTIONS) {
      let d = k[a].some((c) => this.keys.has(c) || this.tapped.has(c)) || !!this.touch[a];
      for (const p of pads) {
        if (PAD[a] && PAD[a].some((i) => p.buttons[i] && p.buttons[i].pressed)) { d = true; this.lastDevice = 'gamepad'; }
      }
      cur[a] = d;
    }
    for (const p of pads) {
      if (Math.abs(p.axes[0] || 0) > 0.3) { gx = p.axes[0]; this.lastDevice = 'gamepad'; }
      if (Math.abs(p.axes[1] || 0) > 0.3) { gy = p.axes[1]; this.lastDevice = 'gamepad'; }
    }
    // Enter acts as Start (pause) while playing; the Arcade Launcher maps the pad's Start to Enter
    if (this.enterIsPause && (this.keys.has('Enter') || this.tapped.has('Enter') || this.keys.has('NumpadEnter'))) cur.pause = true;
    const sx = this.stick.x, sy = this.stick.y;
    if (Math.abs(sx) > 0.3) { cur.left = cur.left || sx < -0.3; cur.right = cur.right || sx > 0.3; }
    if (Math.abs(sy) > 0.45) { cur.up = cur.up || sy < -0.45; cur.down = cur.down || sy > 0.45; }
    if (gx < -0.3) cur.left = true; if (gx > 0.3) cur.right = true;
    if (gy < -0.5) cur.up = true; if (gy > 0.5) cur.down = true;
    this.axisX = (cur.right ? 1 : 0) - (cur.left ? 1 : 0);
    if (Math.abs(sx) > 0.15) this.axisX = sx; else if (Math.abs(gx) > 0.3) this.axisX = gx;
    this.axisY = (cur.down ? 1 : 0) - (cur.up ? 1 : 0);
    if (Math.abs(sy) > 0.15) this.axisY = sy; else if (Math.abs(gy) > 0.3) this.axisY = gy;
    this.cur = cur;
    // a tap that was already released counts as pressed for exactly one poll
    if (this.tapped.size) { for (const a of ACTIONS) if (cur[a] && this.prev[a] && k[a].some((c) => this.tapped.has(c))) this.prev[a] = false; this.tapped.clear(); }
    this.anyPressed = this.anyKey || ACTIONS.some((a) => cur[a] && !this.prev[a]);
    this.anyKey = false;
  }

  down(a) { return !!this.cur[a]; }
  pressed(a) { return !!this.cur[a] && !this.prev[a]; }
  released(a) { return !this.cur[a] && !!this.prev[a]; }
  // synthetic control for demo mode
  clear() { this.keys.clear(); this.touch = {}; this.cur = {}; this.prev = {}; this.axisX = 0; this.axisY = 0; }
}

export const input = new Input();

// A fake input driven by the demo AI, with the same interface.
export class BotInput {
  constructor() { this.cur = {}; this.prev = {}; this.axisX = 0; this.axisY = 0; }
  set(a, v) { this.cur[a] = v; }
  step() { this.prev = { ...this.cur }; }
  sync() { this.axisX = (this.cur.right ? 1 : 0) - (this.cur.left ? 1 : 0); this.axisY = (this.cur.down ? 1 : 0) - (this.cur.up ? 1 : 0); }
  down(a) { return !!this.cur[a]; }
  pressed(a) { return !!this.cur[a] && !this.prev[a]; }
  released(a) { return !this.cur[a] && !!this.prev[a]; }
}
