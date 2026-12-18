// Keyboard + mouse → InputFrame. Pressed flags are edge-triggered and cleared by frame().
const SENS = 0.0022; // radians per pixel at sensitivity 1
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyC', 'KeyE', 'KeyR', 'KeyN', 'Enter']);

/** settings: the live settings object (sensitivity, invertY, smoothing are read on every event). */
export function createInput(canvas, settings = { sensitivity: 1, invertY: false, smoothing: 0 }) {
  const held = new Set();
  let pressed = {};
  const listeners = [];
  const st = { yaw: Math.PI, pitch: -0.08, locked: false, free: false, everLocked: false };   // free: playing without mouse capture (the page refused it)
  const active = () => st.locked || st.free;
  let escFn = null;
  const aim = { yaw: Math.PI, pitch: -0.08 }; // where the mouse has put the view; st follows it (smoothing)
  const press = k => { pressed[k] = true; };

  const typing = e => e.target instanceof HTMLElement && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable);
  addEventListener('keydown', e => {
    if (typing(e)) return;   // let people type their name
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Escape' && st.free && escFn) { escFn(); return; }
    held.add(e.code);
    if (e.code === 'Space') press('jump');
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') press('dash');
    if (e.code === 'KeyC') press('slam');
    if (e.code === 'KeyE') press('grapple');
    if (e.code === 'KeyR') press('restart');
    if (e.code === 'KeyN') press('next');
    if (e.code === 'Enter') press('enter');
  });
  addEventListener('keyup', e => held.delete(e.code));
  // Without capture nothing can hold the cursor in the window, so leaving it (or switching away) pauses
  // the run instead of letting it carry on without you.
  const leftWindow = () => { held.clear(); if (st.free && escFn) escFn(); };
  addEventListener('blur', leftWindow);
  document.addEventListener('mouseout', e => { if (!e.relatedTarget) leftWindow(); });
  canvas.addEventListener('mousedown', e => {
    if (!active()) return;
    if (e.button === 0) press('strike');
    if (e.button === 2) press('deflect');
  });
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
      const f = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0);
      const r = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0);
      let mx = fx * f + rx * r, mz = fz * f + rz * r;
      const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
      const out = {
        move: { x: mx, z: mz },
        jumpPressed: !!pressed.jump, jumpHeld: held.has('Space'),
        strikePressed: !!pressed.strike, dashPressed: !!pressed.dash, slamPressed: !!pressed.slam,
        grapplePressed: !!pressed.grapple, grappleHeld: held.has('KeyE'), deflectPressed: !!pressed.deflect,
        forward: { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) },
        restart: !!pressed.restart, next: !!pressed.next, enter: !!pressed.enter,
      };
      pressed = {};
      return out;
    },
  };
}
