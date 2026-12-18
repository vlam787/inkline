// Keyboard + mouse → InputFrame. Pressed flags are edge-triggered and cleared by frame().
const SENS = 0.0022;
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyC', 'KeyE', 'KeyR', 'KeyN', 'Enter']);

export function createInput(canvas) {
  const held = new Set();
  let pressed = {};
  const listeners = [];
  const st = { yaw: Math.PI, pitch: -0.08, locked: false };
  const press = k => { pressed[k] = true; };

  addEventListener('keydown', e => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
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
  addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousedown', e => {
    if (!st.locked) return;
    if (e.button === 0) press('strike');
    if (e.button === 2) press('slam');
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('mousemove', e => {
    if (!st.locked) return;
    st.yaw -= e.movementX * SENS;
    st.pitch = Math.max(-1.2, Math.min(1.2, st.pitch - e.movementY * SENS));
  });
  document.addEventListener('pointerlockchange', () => {
    st.locked = document.pointerLockElement === canvas;
    if (!st.locked) held.clear();
    for (const fn of listeners) fn(st.locked);
  });

  return {
    st,
    /** must be called from a click handler */
    lock() {
      try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* refused */ }
    },
    onLockChange: fn => listeners.push(fn),
    frame() {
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
        grapplePressed: !!pressed.grapple,
        forward: { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) },
        restart: !!pressed.restart, next: !!pressed.next, enter: !!pressed.enter,
      };
      pressed = {};
      return out;
    },
  };
}
