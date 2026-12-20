// Keyboard + mouse → InputFrame. Pressed flags are edge-triggered and cleared by frame().
const SENS = 0.0022; // radians per pixel at sensitivity 1
import { DEFAULT_BINDS, actionFor } from './keybinds.js';
const FIXED = { KeyN: 'next', Enter: 'enter' };   // results-screen keys, not rebindable

/** settings: the live settings object (sensitivity, invertY, smoothing are read on every event).
 *  binds(): the current key bindings (see keybinds.js), read on every event so rebinding applies at once. */
export function createInput(canvas, settings = { sensitivity: 1, invertY: false, smoothing: 0 }, binds = () => DEFAULT_BINDS) {
  const held = new Set();
  let pressed = {}, pressedAt = {};   // pressedAt: when each press happened (ms), for the rhythm run's timing
  let capture = null;   // while set, the next key or mouse button goes to it (rebinding) instead of the game
  const isHeld = a => binds()[a].some(c => held.has(c));
  const down = code => {
    held.add(code);
    const a = actionFor(binds(), code);
    if (a) press(a);
    else if (FIXED[code]) press(FIXED[code]);
  };
  const listeners = [];
  const st = { yaw: Math.PI, pitch: -0.08, locked: false, free: false, everLocked: false };   // free: playing without mouse capture (the page refused it)
  const active = () => st.locked || st.free;
  let escFn = null;
  const aim = { yaw: Math.PI, pitch: -0.08 }; // where the mouse has put the view; st follows it (smoothing)
  const press = k => { pressed[k] = true; pressedAt[k] ??= performance.now(); };

  const typing = e => e.target instanceof HTMLElement && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable);
  addEventListener('keydown', e => {
    if (capture) { e.preventDefault(); e.stopPropagation(); const fn = capture; capture = null; fn(e.code); return; }
    if (typing(e)) return;   // let people type their name
    if (actionFor(binds(), e.code) || FIXED[e.code]) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Escape' && st.free && escFn) { escFn(); return; }
    down(e.code);
  }, true);
  addEventListener('keyup', e => held.delete(e.code));
  // mouse buttons are bindable too; while rebinding, a click anywhere is the new binding
  addEventListener('mousedown', e => {
    if (!capture) return;
    e.preventDefault(); e.stopPropagation(); const fn = capture; capture = null; fn(`Mouse${e.button}`);
  }, true);
  addEventListener('mouseup', e => held.delete(`Mouse${e.button}`));
  // Without capture nothing can hold the cursor in the window, so leaving it (or switching away) pauses
  // the run instead of letting it carry on without you.
  const leftWindow = () => { held.clear(); if (st.free && escFn) escFn(); };
  addEventListener('blur', leftWindow);
  document.addEventListener('mouseout', e => { if (!e.relatedTarget) leftWindow(); });
  canvas.addEventListener('mousedown', e => {
    if (!active()) return;
    e.preventDefault();   // side buttons would otherwise go back a page
    down(`Mouse${e.button}`);
  });
  canvas.addEventListener('auxclick', e => e.preventDefault());
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('mousemove', e => {
    if (!active()) return;
    const k = SENS * settings.sensitivity;
    aim.yaw -= e.movementX * k;
    aim.pitch = Math.max(-1.25, Math.min(1.25, aim.pitch - e.movementY * k * (settings.invertY ? -1 : 1)));
    if (!settings.smoothing) { st.yaw = aim.yaw; st.pitch = aim.pitch; }
  });
  document.addEventListener('pointerlockchange', () => {
    st.locked = document.pointerLockElement === canvas;
    if (st.locked) { setFree(false); st.everLocked = true; }
    if (!st.locked) held.clear();
    for (const fn of listeners) fn(st.locked);
  });

  function setFree(on) {
    st.free = on; canvas.style.cursor = on ? 'none' : '';
    if (!on) held.clear();
  }

  return {
    st,
    /** true while the game should take mouse input (captured, or free mode) */
    get active() { return active(); },
    setFree,
    /** the next key or mouse button pressed goes to fn(code) instead of the game (Escape included) */
    captureNext(fn) { capture = fn; held.clear(); },
    cancelCapture() { capture = null; },
    onEscape: fn => { escFn = fn; },
    /** must be called from a click handler */
    lock() {
      try { const r = canvas.requestPointerLock && canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* refused */ }
    },
    onLockChange: fn => listeners.push(fn),
    setView(yaw, pitch) { st.yaw = aim.yaw = yaw; st.pitch = aim.pitch = pitch; },
    frame(dt = 1 / 60) {
      if (settings.smoothing) {
        const f = 1 - Math.pow(settings.smoothing * 0.92, dt * 60);
        st.yaw += (aim.yaw - st.yaw) * f; st.pitch += (aim.pitch - st.pitch) * f;
      } else { st.yaw = aim.yaw; st.pitch = aim.pitch; }
      const { yaw, pitch } = st;
      const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
      const f = (isHeld('forward') ? 1 : 0) - (isHeld('back') ? 1 : 0);
      const r = (isHeld('right') ? 1 : 0) - (isHeld('left') ? 1 : 0);
      let mx = fx * f + rx * r, mz = fz * f + rz * r;
      const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
      const out = {
        move: { x: mx, z: mz },
        jumpPressed: !!pressed.jump, jumpHeld: isHeld('jump'),
        strikePressed: !!pressed.strike, strikeHeld: isHeld('strike'), leftPressed: !!pressed.left, rightPressed: !!pressed.right, pressedAt,
        dashPressed: !!pressed.dash, slamPressed: !!pressed.slam,
        grapplePressed: !!pressed.grapple, grappleHeld: isHeld('grapple'), deflectPressed: !!pressed.deflect, deflectHeld: isHeld('deflect'),
        forward: { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) },
        restart: !!pressed.restart, next: !!pressed.next, enter: !!pressed.enter, inspect: !!pressed.inspect,
      };
      pressed = {}; pressedAt = {};
      return out;
    },
  };
}
