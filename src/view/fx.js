import * as THREE from 'three';
import { COL } from './scene.js';
import { groundTopBelow } from '../sim/physics.js';
import { accent, onAccent } from '../accent.js';
import { LOOK } from '../theme.js';
const SPLAT = LOOK.splat;

// Ink everywhere: instanced ink droplets, splats left on the ground, a dry-brush trail behind the
// player, an ink rope while grappling, slash marks on kills, and ink across the screen.
// impact trauma per event (0..1); the shake is trauma squared, so small hits stay subtle and big ones jolt
const SHAKE = { stomp: 0.5, breakWall: 0.45, kill: 0.42, slamLand: 0.7, death: 0.75, blocked: 0.4, breakFloor: 0.35, pierce: 0.55, dash: 0.18, land: 0.12, strike: 0.1 };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAX_DROPS = 600, MAX_SPLATS = 30, TRAIL_PTS = 140, TRAIL_LIFE = 1.3;
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.draw = draw; draw(c.getContext('2d'), w, h); return c; }
function tex(c) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  onAccent(() => { const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); c.draw(g, c.width, c.height); t.needsUpdate = true; });
  return t;
}

/** An ink splat: a lumpy blob with droplets flung around it. */
function drawSplat(g, w, seed, color = `rgba(${SPLAT},1)`) {
  let s = seed * 7919 + 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cx = w / 2, cy = w / 2;
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2, rr = w * (0.16 + r() * 0.1); g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  g.fill();
  for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2, d = w * (0.2 + r() * 0.26), rr = w * (0.01 + r() * 0.04);
    g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rr, 0, Math.PI * 2); g.fill();
    g.lineWidth = rr * 0.9; g.strokeStyle = color; g.beginPath();
    g.moveTo(cx + Math.cos(a) * w * 0.18, cy + Math.sin(a) * w * 0.18); g.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); g.stroke();
  }
}

/** Hit marks: an ink splat cut by red. kind 0 cross, 1 claw, 2 crescent, 3 shatter. */
function burstTex(kind, seed) {
  return tex(canvas(256, 256, (g, w) => {
    g.globalAlpha = 0.35; drawSplat(g, w, seed + 1, `rgba(${SPLAT},1)`); g.globalAlpha = 1;
    g.save(); g.translate(w / 2, w / 2);
    const cut = (len, wid, a, ox = 0, oy = 0) => {
      g.save(); g.translate(ox, oy); g.rotate(a);
      g.fillStyle = accent.hex; g.beginPath(); g.moveTo(-len, 0); g.lineTo(0, -wid); g.lineTo(len, 0); g.lineTo(0, wid); g.closePath(); g.fill();
      g.fillStyle = '#f3f2ef'; g.beginPath(); g.moveTo(-len * 0.75, 0); g.lineTo(0, -wid * 0.22); g.lineTo(len * 0.75, 0); g.lineTo(0, wid * 0.22); g.closePath(); g.fill();
      g.restore();
    };
    if (kind === 0) { cut(120, 10, -0.75); cut(120, 10, 0.75); }
    else if (kind === 1) { for (let i = -1; i <= 1; i++) cut(105 - Math.abs(i) * 15, 7, -0.9, i * 26, i * -18); }
    else if (kind === 2) {
      for (const [r, wd, col] of [[92, 15, accent.hex], [92, 3.5, '#f3f2ef']]) {
        g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = wd;
        g.beginPath(); g.arc(-30, 10, r, -1.6, 0.5); g.stroke();
      }
    } else {
      for (let i = 0; i < 7; i++) cut(60 + (i * 37) % 50, 6, i / 7 * Math.PI + seed, Math.cos(i * 2) * 8, Math.sin(i * 2) * 8);
    }
    g.restore();
  }));
}
/** a long thin cut: sharp at both ends, red edges and a white-hot centre (or ink) */
function slashTex(ink) {
  return tex(canvas(512, 48, (g, w, h) => {
    const cy = h / 2;
    g.fillStyle = ink ? `rgb(${SPLAT})` : accent.hex;
    g.beginPath(); g.moveTo(0, cy); g.quadraticCurveTo(w * 0.55, cy - h * 0.48, w, cy); g.quadraticCurveTo(w * 0.55, cy + h * 0.2, 0, cy); g.fill();
    g.fillStyle = ink ? '#4a4845' : '#fff6ee';
    g.beginPath(); g.moveTo(w * 0.08, cy); g.quadraticCurveTo(w * 0.55, cy - h * 0.16, w * 0.95, cy); g.quadraticCurveTo(w * 0.55, cy + h * 0.04, w * 0.08, cy); g.fill();
  }));
}

/** Dry-brush texture for the trail: streaks along its length, ragged edges. */
function brushTex() {
  return tex(canvas(256, 64, (g, w, h) => {
    for (let y = 0; y < h; y += 2) {
      const edge = 1 - Math.pow(Math.abs(y - h / 2) / (h / 2), 3);
      for (let x = 0; x < w; x += 4) {
        const a = edge * (0.55 + 0.45 * Math.random()) * (Math.random() < 0.12 * (1 - edge) + 0.05 ? 0 : 1);
        g.fillStyle = `rgba(${SPLAT},${a.toFixed(2)})`; g.fillRect(x, y, 5, 2);
      }
    }
  }));
}

/** Screen overlays as data URLs: ink speed streaks round the edges, and a big splash for heavy hits. */
function screenArt() {
  const streaks = canvas(1024, 640, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2, r0 = 0.42 + Math.random() * 0.12, r1 = r0 + 0.12 + Math.random() * 0.3;
      g.strokeStyle = `rgba(${SPLAT},${(0.25 + Math.random() * 0.45).toFixed(2)})`;
      g.lineWidth = 1 + Math.random() * 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r0 * w, cy + Math.sin(a) * r0 * h); g.lineTo(cx + Math.cos(a) * r1 * w, cy + Math.sin(a) * r1 * h); g.stroke();
    }
  });
  const splash = canvas(1024, 640, (g, w, h) => {
    for (const [x, y, s] of [[0, 0, 360], [w, 0, 300], [0, h, 320], [w, h, 380], [w * 0.5, h + 40, 260]]) {
      g.save(); g.translate(x - s / 2, y - s / 2); drawSplat(g, s, Math.round(x + y + s), `rgba(${SPLAT},.9)`); g.restore();
    }
  });
  return { streaks: streaks.toDataURL(), splash: splash.toDataURL() };
}

export function createFx(scene, camera = null) {
  // ---------- droplets ----------
  // drops are white underneath and coloured per drop: the usual ink, or the worn finish's on a kill (tintNow)
  const dropMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.65, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_DROPS);
  dropMesh.frustumCulled = false; dropMesh.count = 0; scene.add(dropMesh);
  const inkCol = new THREE.Color(COL.ink); let tintNow = null;
  dropMesh.setColorAt(0, inkCol);
  const drops = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), vtmp = new THREE.Vector3(), stmp = new THREE.Vector3();
  function drop(x, y, z, vx, vy, vz, size, life, blocks) {
    if (drops.length >= MAX_DROPS) drops.shift();
    // groundTopBelow works from a body centre, so lift the point by the body's half-height
    const floor = blocks ? groundTopBelow({ x, y: y + 0.91, z }, blocks) : null;
    drops.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(vx, vy, vz), size, life, max: life, floor: floor ?? -1e9, col: tintNow });
  }
  function spray(at, n, speed, up0, size, blocks, dir = null, spread = 1) {
    n = Math.round(n * 0.5);   // keep the screen readable
    for (let i = 0; i < n; i++) {
      let vx = rnd(speed * spread), vz = rnd(speed * spread);
      if (dir) { vx += dir.x * speed; vz += dir.z * speed; }
      drop(at.x + rnd(0.2), at.y + rnd(0.2), at.z + rnd(0.2), vx, up0 * (0.4 + Math.random()), vz, size * (0.5 + Math.random()), 0.5 + Math.random() * 0.6, blocks);
    }
  }

  // ---------- splats on the ground ----------
  const splatTex = [1, 2, 3, 4].map(k => tex(canvas(128, 128, (g, w) => drawSplat(g, w, k))));
  let splatWhite = null;   // white splats, coloured by the material, for a finish's kill ink
  const splats = [];
  const splatGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function splat(x, z, y, size, life = 3.5) {
    if (y === null || y === undefined) return;
    let s = splats.length >= MAX_SPLATS ? splats.shift() : null;
    if (!s) {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      s = { mesh: new THREE.Mesh(splatGeo, mat) }; scene.add(s.mesh);
    }
    const k = Math.floor(Math.random() * splatTex.length);
    if (tintNow) { splatWhite = splatWhite || [1, 2, 3, 4].map(j => tex(canvas(128, 128, (g, w) => drawSplat(g, w, j, 'rgba(255,255,255,1)')))); s.mesh.material.map = splatWhite[k]; s.mesh.material.color.copy(tintNow); s.peak = 0.75; }
    else { s.mesh.material.map = splatTex[k]; s.mesh.material.color.set(0xffffff); s.peak = 0.4; }
    s.mesh.material.needsUpdate = true; s.mesh.material.opacity = s.peak;
    s.mesh.position.set(x, y + 0.015, z); s.mesh.rotation.y = Math.random() * Math.PI * 2;
    s.mesh.scale.setScalar(0.01); s.size = size; s.life = life; s.max = life; s.mesh.visible = true;
    splats.push(s);
  }
  const splatUnder = (P, blocks, size, maxDrop = 6) => {
    const y = groundTopBelow({ x: P.x, y: P.y, z: P.z }, blocks);
    if (y !== null && P.y - y < maxDrop) splat(P.x + rnd(0.3), P.z + rnd(0.3), y, size);
  };

  // ---------- brush trail ----------
  const tPos = new Float32Array(TRAIL_PTS * 2 * 3), tCol = new Float32Array(TRAIL_PTS * 2 * 4), tUv = new Float32Array(TRAIL_PTS * 2 * 2);
  const idx = []; for (let i = 0; i < TRAIL_PTS - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3).setUsage(THREE.DynamicDrawUsage));
  tGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 4).setUsage(THREE.DynamicDrawUsage));
  tGeo.setAttribute('uv', new THREE.BufferAttribute(tUv, 2).setUsage(THREE.DynamicDrawUsage));
  tGeo.setIndex(idx);
  const trailMesh = new THREE.Mesh(tGeo, new THREE.MeshBasicMaterial({ map: brushTex(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  trailMesh.frustumCulled = false; scene.add(trailMesh);
  const trail = []; let trailDist = 0, boost = 0;

  // ---------- grapple rope ----------
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.012, 1, 6, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: COL.ink }));
  rope.visible = false; scene.add(rope);

  // ---------- bursts ----------
  let burstTexs = null, slashTexs = null; const bursts = [], slashes = [];
  const carry = new THREE.Vector3();   // hit marks made mid-dash drift along with you
  function burst(pos, size = 1.6, kind = Math.floor(Math.random() * 4)) {
    burstTexs = burstTexs || [0, 1, 2, 3].map(k => [0, 1].map(v => burstTex(k, v * 3 + k)));
    const map = burstTexs[kind][Math.floor(Math.random() * 2)];
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, rotation: Math.random() * Math.PI * 2 }));
    s.position.copy(pos); s.renderOrder = 10; scene.add(s);
    bursts.push({ s, life: 0.4, max: 0.4, size: size * 0.8, vel: carry.clone() });
  }
  /** a cut line across the view: shoots out to full length, then thins away */
  function slashLine(pos, angle, len, { ink = false, delay = 0, life = 0.24, width = 0.32 } = {}) {
    width *= 1.7;
    slashTexs = slashTexs || [slashTex(false), slashTex(true)];
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: slashTexs[ink ? 1 : 0], depthTest: false, transparent: true, rotation: angle }));
    s.position.copy(pos); s.renderOrder = 11; s.visible = false; s.scale.set(0.01, 0.01, 1); scene.add(s);
    slashes.push({ s, delay, life, max: life, len, width, vel: carry.clone() });
  }
  // the hit effects: a different one on each kill
  const STYLES = ['single', 'cross', 'claw', 'crescent', 'flurry', 'shatter', 'double'];
  let lastStyle = '';
  function hitEffect(at, big) {
    const opts = STYLES.filter(x => x !== lastStyle), st = lastStyle = opts[Math.floor(Math.random() * opts.length)];
    const a = Math.random() * Math.PI, L = (big ? 7 : 5.5) * (0.85 + Math.random() * 0.3), inkish = false;   // cut lines stay red so they never blend into black enemies
    switch (st) {
      case 'single': slashLine(at, a, L * 1.2, { ink: inkish, width: 0.4 }); burst(at, 1.3, 2); break;
      case 'cross': slashLine(at, a, L, {}); slashLine(at, a + Math.PI / 2 + rnd(0.3), L, { delay: 0.06, ink: inkish }); burst(at, 1.4, 0); break;
      case 'claw': for (let i = -1; i <= 1; i++) {
        const off = new THREE.Vector3(Math.cos(a + Math.PI / 2), Math.sin(a + Math.PI / 2), 0).multiplyScalar(i * 0.45);
        slashLine(at.clone().add(off), a, L * (1 - Math.abs(i) * 0.2), { delay: (i + 1) * 0.03, width: 0.22 });
      } burst(at, 1.2, 1); break;
      case 'crescent': burst(at, 1.8, 2); slashLine(at, a, L * 0.8, { width: 0.2, delay: 0.04 }); break;
      case 'flurry': for (let i = 0; i < 6; i++) slashLine(at.clone().add(new THREE.Vector3(rnd(0.6), rnd(0.6), 0)), Math.random() * Math.PI, L * (0.4 + Math.random() * 0.3), { delay: i * 0.025, width: 0.18, life: 0.16 }); break;
      case 'shatter': burst(at, 2.0, 3); slashLine(at, a, L * 0.9, { width: 0.25 }); break;
      case 'double': slashLine(at, a, L, { width: 0.3 }); slashLine(at, a + 0.12, L * 0.9, { delay: 0.05, width: 0.16 }); burst(at, 1.1, Math.floor(Math.random() * 4)); break;
    }
  }
  // shards for breaking floors
  const shardMat = new THREE.MeshBasicMaterial({ color: COL.top, side: THREE.DoubleSide }), shardGeo = new THREE.PlaneGeometry(1, 0.6);
  const shards = [];

  // ---------- screen ink ----------
  const art = screenArt();
  const sl = document.getElementById('speedlines'), sp = document.getElementById('inksplash');
  if (sp) sp.style.backgroundImage = `url(${art.splash})`;
  function screenSplash(k) {
    if (!sp || reduced) return;
    sp.style.transition = 'none'; sp.style.opacity = String(k * 0.45);
    void sp.offsetWidth; // restart the fade
    sp.style.transition = ''; sp.style.opacity = '0';
  }

  let shake = 0, lastPos = null, stepDist = 0, kickDir = 1, shakeT = 0, cleanKill = false, noSlash = () => false, killInk = () => null;   // cleanKill: any kill burst equipped replaces the cut marks, spray and splash

  function onEvent(e, world) {
    if (SHAKE[e.type]) {
      shake = Math.min(1, Math.max(shake, SHAKE[e.type]) + (e.type === 'kill' ? 0.08 : 0));
      kickDir = Math.random() < 0.5 ? -1 : 1; shakeT = Math.random() * 100;
    }
    const B = world.blocks.filter(o => o.kind !== 'barrier'), pb = world.player.body, P = new THREE.Vector3(pb.pos.x, pb.pos.y, pb.pos.z);
    const feet = P.clone().add(new THREE.Vector3(0, -0.85, 0));
    const hv = new THREE.Vector3(pb.vel.x, 0, pb.vel.z), hd = hv.lengthSq() > 1e-4 ? hv.clone().normalize() : null;
    switch (e.type) {
      case 'kill': case 'pierce': {
        const en = e.enemy, at = new THREE.Vector3(en.pos.x, en.pos.y, en.pos.z);
        const out = at.clone().sub(P).setY(0); if (out.lengthSq() < 1e-6) out.set(0, 0, -1); out.normalize();
        if (e.type === 'kill') {
          {
            // keep the cut marks a few metres ahead of the eye, even when you have dashed right through
            let fxAt = at.clone().addScaledVector(out, 2.6).add(new THREE.Vector3(0, 0.5, 0));
            if (fxAt.distanceTo(P) < 5) fxAt = P.clone().addScaledVector(hd || out, 6).add(new THREE.Vector3(0, 0.45, 0));
            if (e.via === 'dash') carry.set(pb.vel.x, 0, pb.vel.z).multiplyScalar(0.9); else carry.set(0, 0, 0);
            if (!cleanKill && !noSlash()) hitEffect(fxAt, e.via !== 'dash'); carry.set(0, 0, 0);   // a kill burst takes the place of the cut marks
          }
          const kc = killInk(); tintNow = kc != null ? new THREE.Color(kc) : null;   // a worn finish splashes its own ink
          if (!cleanKill) spray(at.clone().addScaledVector(out, 0.8), tintNow ? 60 : 42, 7, 9, tintNow ? 0.11 : 0.09, B, out, 1);
          if (!cleanKill) for (let k = 0; k < 3; k++) splatUnder(at.clone().addScaledVector(out, 1 + k * 1.6).add(new THREE.Vector3(rnd(1), 0, rnd(1))), B, 1.4 + Math.random() * 1.4, 8);
          if (!cleanKill) screenSplash(e.via === 'dash' ? 0.25 : 0.35);
          tintNow = null;
        } else {
          spray(at, 30, 9, 5, 0.08, B, out, 0.6); screenSplash(0.5);
        }
        break;
      }
      case 'slamLand':
        for (let i = 0; i < 70; i++) { const a = i / 70 * Math.PI * 2; drop(feet.x + Math.cos(a) * 0.6, feet.y + 0.1, feet.z + Math.sin(a) * 0.6, Math.cos(a) * (8 + Math.random() * 6), 3 + Math.random() * 5, Math.sin(a) * (8 + Math.random() * 6), 0.07 + Math.random() * 0.08, 0.6 + Math.random() * 0.4, B); }
        splatUnder(P, B, 4.5, 3);
        for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + rnd(0.3); splatUnder(P.clone().add(new THREE.Vector3(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6)), B, 1.2 + Math.random(), 3); }
        for (const en of e.kills) { const at = new THREE.Vector3(en.pos.x, en.pos.y, en.pos.z); burst(at.add(new THREE.Vector3(0, 1.4, 0)), 1.4); }
        screenSplash(0.55);
        break;
      case 'slam': spray(P, 14, 2, 6, 0.06, B); break;
      case 'stomp': {   // the shell cracks open under your feet: a ring of ink out from the crown, flicked upward
        const at = new THREE.Vector3(e.enemy.pos.x, e.enemy.pos.y + 0.5, e.enemy.pos.z);
        for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; drop(at.x, at.y, at.z, Math.cos(a) * (5 + Math.random() * 4), 2 + Math.random() * 5, Math.sin(a) * (5 + Math.random() * 4), 0.06 + Math.random() * 0.07, 0.5 + Math.random() * 0.4, B); }
        burst(at.clone().add(new THREE.Vector3(0, 0.6, 0)), 1.2);   // the shake comes from SHAKE.stomp
        break;
      }
      case 'parry': if (e.pos) spray(new THREE.Vector3(e.pos.x, e.pos.y, e.pos.z), 22, 6, 4, 0.05, B); break;
      case 'breakWall': spray(P, 26, 7, 4, 0.07, B); screenSplash(0.25); break;
      case 'breakFloor':
        for (let i = 0; i < 22; i++) {
          const m = new THREE.Mesh(shardGeo, shardMat); m.position.copy(feet).add(new THREE.Vector3(rnd(2), 0, rnd(2))); m.scale.setScalar(0.3 + Math.random() * 0.4);
          scene.add(m); shards.push({ m, v: new THREE.Vector3(rnd(5), Math.random() * 3, rnd(5)), life: 0.9 });
        }
        spray(feet, 30, 6, 6, 0.08, B);
        break;
      case 'jump': spray(feet, 12, 2.5, 3, 0.05, B); splatUnder(P, B, 0.9, 1.2); break;
      case 'grappleJump': case 'airJump':
        for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; drop(feet.x, feet.y, feet.z, Math.cos(a) * 6, -4 - Math.random() * 4, Math.sin(a) * 6, 0.06 + Math.random() * 0.05, 0.8, B); }
        boost = 0.25; break;
      case 'land': spray(feet, 16, 3, 3, 0.06, B); splatUnder(P, B, 1.3, 1.5); break;
      case 'dash': spray(P, 26, 3, 2, 0.07, B, e.dir ? new THREE.Vector3(-e.dir.x, 0, -e.dir.z) : null, 0.8); boost = 0.35; screenSplash(0.18); break;
      case 'strike': boost = 0.2; break;
      case 'grapple': spray(P, 14, 3, 4, 0.05, B); boost = 0.4; break;
      case 'whiff': if (hd) spray(P.clone().addScaledVector(hd, 1), 10, 3, 2, 0.05, B, hd, 0.7); break;
      case 'blocked': if (e.enemy) spray(new THREE.Vector3(e.enemy.pos.x, e.enemy.pos.y + 0.5, e.enemy.pos.z), 20, 5, 5, 0.06, B); break;
      case 'death': spray(P, 60, 8, 8, 0.1, B); screenSplash(0.9); break;
    }
  }

  function updateTrail(world, dt, now) {
    const p = world.player, b = p.body, speed = Math.hypot(b.vel.x, b.vel.z);
    boost = Math.max(0, boost - dt);
    const pos = { x: b.pos.x, y: b.pos.y - 0.86, z: b.pos.z };
    const last = trail[trail.length - 1];
    const moved = last ? Math.hypot(pos.x - last.x, pos.y - last.y, pos.z - last.z) : 99;
    if (world.state !== 'dead' && moved > 0.3 && speed > 3) {
      if (last && moved > 6) trail.length = 0;  // teleport or restart: start a new stroke
      trailDist += Math.min(moved, 6);
      trail.push({ ...pos, t: now, w: Math.min(0.9, 0.22 + speed * 0.018 + (p.dash || p.lunge ? 0.35 : 0) + boost), d: trailDist });
      if (trail.length > TRAIL_PTS) trail.shift();
    }
    while (trail.length && now - trail[0].t > TRAIL_LIFE) trail.shift();
    const n = trail.length;
    for (let i = 0; i < n; i++) {
      const a = trail[i], nb = trail[Math.min(n - 1, i + 1)], pa = trail[Math.max(0, i - 1)];
      let dx = nb.x - pa.x, dz = nb.z - pa.z; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const age = (now - a.t) / TRAIL_LIFE, fade = 1 - age, taper = Math.min(1, i / 4) * fade;
      const w = a.w * taper, sx = -dz * w, sz = dx * w;
      tPos.set([a.x + sx, a.y, a.z + sz, a.x - sx, a.y, a.z - sz], i * 6);
      const al = Math.max(0, fade * 0.85);
      tCol.set([1, 1, 1, al, 1, 1, 1, al], i * 8);
      tUv.set([a.d * 0.12, 0, a.d * 0.12, 1], i * 4);
    }
    tGeo.setDrawRange(0, Math.max(0, n - 1) * 6);
    tGeo.attributes.position.needsUpdate = true; tGeo.attributes.color.needsUpdate = true; tGeo.attributes.uv.needsUpdate = true;
  }

  function update(dt, world, now = performance.now() / 1000) {
    const B = world.seenBlocks || (world.seenBlocks = world.blocks.filter(o => o.kind !== 'barrier')), p = world.player, b = p.body;
    // continuous ink while moving fast, dashing or lunging
    if (world.state === 'running') {
      const speed = Math.hypot(b.vel.x, b.vel.z);
      if (p.dash || p.lunge || p.grapple) spray(b.pos, 3, 1.5, 1, 0.05, B);
      // footsteps: a little flick of ink every couple of metres on the ground
      if (lastPos && b.onGround && speed > 4) {
        stepDist += Math.hypot(b.pos.x - lastPos.x, b.pos.z - lastPos.z);
        if (stepDist > 2.4) {
          stepDist = 0;
          spray({ x: b.pos.x, y: b.pos.y - 0.85, z: b.pos.z }, 5, 1.5, 2, 0.04, B);
          if (Math.random() < 0.4) splatUnder(b.pos, B, 0.5 + Math.random() * 0.4, 1.2);
        }
      }
    }
    lastPos = { x: b.pos.x, z: b.pos.z };
    updateTrail(world, dt, now);

    // rope
    if (p.grapple) {
      // from the right hand (just below and right of the view), not the eye: from the eye it fills the screen
      const a = p.grapple.point, from = camera ? camera.localToWorld(vtmp.set(0.34, -0.36, -0.55)) : vtmp.set(b.pos.x, b.pos.y + 0.3, b.pos.z);
      const d = stmp.set(a.x, a.y, a.z).sub(from), L = d.length();
      rope.visible = L > 0.01; rope.position.copy(from); rope.scale.set(1, L, 1);
      rope.quaternion.setFromUnitVectors(up, d.normalize());
    } else rope.visible = false;

    // droplets
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.life -= dt;
      d.v.y -= 22 * dt; d.p.addScaledVector(d.v, dt);
      if (d.p.y <= d.floor) { // hit the ground: sometimes leave a tiny splat
        if (Math.random() < 0.08) splat(d.p.x, d.p.z, d.floor, d.size * 6, 4);
        d.life = 0;
      }
      if (d.life <= 0) drops.splice(i, 1);
    }
    let n = 0;
    for (const d of drops) {
      // shrink drops that come close to the eye so they never blot out the view
      const eye = Math.hypot(d.p.x - b.pos.x, d.p.y - b.pos.y - 0.48, d.p.z - b.pos.z);
      const k = d.life / d.max, s = d.size * (0.35 + 0.65 * k) * Math.min(1, Math.max(0, (eye - 0.8) / 2.2)), spd = d.v.length();
      q.setFromUnitVectors(up, spd > 1e-3 ? vtmp.copy(d.v).divideScalar(spd) : up);
      m4.compose(d.p, q, stmp.set(s, s * (1 + Math.min(3, spd * 0.12)), s));
      dropMesh.setColorAt(n, d.col || inkCol); dropMesh.setMatrixAt(n++, m4);
    }
    dropMesh.count = n; dropMesh.instanceMatrix.needsUpdate = true; if (dropMesh.instanceColor) dropMesh.instanceColor.needsUpdate = true;

    // splats grow in, then fade
    for (const s of splats) {
      if (!s.mesh.visible) continue;
      s.life -= dt;
      const age = s.max - s.life;
      s.mesh.scale.setScalar(s.size * Math.min(1, 0.4 + age * 8));
      s.mesh.material.opacity = (s.peak || 0.4) * Math.min(1, s.life / 1.5);
      if (s.life <= 0) s.mesh.visible = false;
    }
    // bursts
    for (let i = bursts.length - 1; i >= 0; i--) {
      const bu = bursts[i]; bu.life -= dt;
      if (bu.life <= 0) { scene.remove(bu.s); bu.s.material.dispose(); bursts.splice(i, 1); continue; }
      const age = 1 - bu.life / bu.max, sz = age < 0.2 ? bu.size * (age / 0.2) * 1.25 : bu.size * (1 - Math.max(0, age - 0.7) / 0.3);
      bu.s.scale.set(sz, sz, 1); bu.s.position.y += dt * 0.6; bu.s.position.addScaledVector(bu.vel, dt);
    }
    for (let i = slashes.length - 1; i >= 0; i--) {
      const sl = slashes[i];
      if (sl.delay > 0) { sl.delay -= dt; continue; }
      sl.s.visible = true; sl.life -= dt; sl.s.position.addScaledVector(sl.vel, dt);
      if (sl.life <= 0) { scene.remove(sl.s); sl.s.material.dispose(); slashes.splice(i, 1); continue; }
      const age = 1 - sl.life / sl.max, grow = Math.min(1, age / 0.18), thin = 1 - Math.max(0, age - 0.3) / 0.7;
      sl.s.scale.set(sl.len * (0.3 + 0.7 * grow) * (1 + age * 0.15), sl.width * thin, 1);
    }
    // shards
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i]; s.life -= dt;
      if (s.life <= 0) { scene.remove(s.m); shards.splice(i, 1); continue; }
      s.v.y -= 14 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += 8 * dt; s.m.rotation.y += 5 * dt;
    }

    shake = Math.max(0, shake - dt * 2.6);
    if (reduced || shake <= 0) return { x: 0, y: 0, r: 0, p: 0 };
    // smooth high-frequency wobble (not white noise), strongest the instant the hit lands
    shakeT += dt; const k = shake * shake, f = 38;
    return {
      x: Math.sin(shakeT * f) * 0.09 * k, y: Math.sin(shakeT * f * 1.31 + 1.7) * 0.07 * k,
      r: kickDir * Math.sin(shakeT * f * 0.8 + 0.4) * 0.035 * k, p: Math.sin(shakeT * f * 1.1 + 2.2) * 0.02 * k,
    };
  }

  function clear() {
    drops.length = 0; dropMesh.count = 0;
    for (const s of splats) s.mesh.visible = false;
    for (const b of bursts) scene.remove(b.s); bursts.length = 0;
    for (const b of slashes) scene.remove(b.s); slashes.length = 0;
    for (const s of shards) scene.remove(s.m); shards.length = 0;
    trail.length = 0; tGeo.setDrawRange(0, 0); rope.visible = false;
    shake = 0; boost = 0; lastPos = null; stepDist = 0;
  }

  return { onEvent, update, clear, setCleanKill(v) { cleanKill = !!v; },
    /** fn() true while a finish is worn: the kill's slash marks would cover it, so they are left out */
    /** a hard shake for a finisher's big moment (0..1) */
    kick(k = 1) { shake = Math.min(1, Math.max(shake, k)); kickDir = Math.random() < 0.5 ? -1 : 1; shakeT = Math.random() * 100; },
    setNoSlash(fn) { noSlash = fn; },
    /** fn() → the worn finish's kill ink colour (a number), or null for the usual ink */
    setKillInk(fn) { killInk = fn; } };
}
