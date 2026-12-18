import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

export const COL = { paper: 0xf7f4ec, ink: 0x16130f, red: 0xe0322b, blue: 0x2f5bea, gold: 0xe2a516, white: 0xfffdf8, rule: 0xa9bde9 };
const BOIL_FPS = 12, VARIANTS = 3;

function canvasTex(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

const pageTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#f7f4ec'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120,150,220,.55)'; g.lineWidth = 3;
  for (let y = 24; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.strokeStyle = 'rgba(224,50,43,.5)'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(70, 0); g.lineTo(70, h); g.stroke();
}, 1);

const scribbleTex = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#fffdf8'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(22,19,15,.55)'; g.lineWidth = 2.2;
  let s = 7; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let k = 0; k < 26; k++) {
    g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y);
    for (let i = 0; i < 8; i++) { x += (r() - 0.5) * 90; y += (r() - 0.5) * 90; g.lineTo(x, y); }
    g.stroke();
  }
});

/** Sketchy box edges: each edge overshoots the corners a little and every variant is jittered differently. */
function sketchEdges(min, max, seed) {
  const [x0, y0, z0] = min, [x1, y1, z1] = max;
  const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  let s = seed * 7919 + 1; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
  const variants = [];
  for (let v = 0; v < VARIANTS; v++) {
    const pos = [];
    for (const [a, b] of E) {
      const A = c[a], B = c[b];
      const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(...d) || 1;
      const over = Math.min(0.18, L * 0.04), j = 0.05;
      for (const [P, sgn] of [[A, -1], [B, 1]]) {
        pos.push(P[0] + d[0] / L * over * sgn + r() * j, P[1] + d[1] / L * over * sgn + r() * j, P[2] + d[2] / L * over * sgn + r() * j);
      }
    }
    const g = new LineSegmentsGeometry(); g.setPositions(pos);
    variants.push(g);
  }
  return variants;
}

function eyes(radius, y = 0.1) {
  const g = new THREE.Group();
  const white = new THREE.MeshBasicMaterial({ color: COL.white }), black = new THREE.MeshBasicMaterial({ color: COL.ink });
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.28, 12, 8), white);
    e.position.set(sx * radius * 0.35, y, radius * 0.85);
    const p = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.13, 8, 6), black);
    p.position.set(0, 0, radius * 0.2);
    e.add(p); g.add(e);
  }
  return g;
}

function blobGeo(r, seed) {
  const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position;
  let s = seed + 3; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const bumps = [...Array(5)].map(() => new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize());
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const n = v.clone().normalize();
    let k = 1; for (const b of bumps) k += 0.12 * Math.max(0, n.dot(b)) ** 3;
    v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function makeEnemy(type, i, mats) {
  const g = new THREE.Group();
  if (type === 'blot') {
    g.add(new THREE.Mesh(blobGeo(0.62, i), mats.inkM));
    g.add(eyes(0.62, 0.12));
  } else if (type === 'floater') {
    const b = new THREE.Mesh(blobGeo(0.55, i + 11), mats.inkM); b.scale.set(1, 1.2, 1); g.add(b);
    g.add(eyes(0.55, 0.15));
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1), mats.inkM); str.position.y = -1.15; g.add(str);
  } else if (type === 'scribbler') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.5, 10), mats.inkM); g.add(body);
    const head = new THREE.Group(); head.position.y = 0.95; head.name = 'aim';
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), mats.inkM));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.7, 8), mats.inkM);
    barrel.rotation.x = Math.PI / 2; barrel.position.z = 0.45; head.add(barrel);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mats.redM); eye.position.set(0, 0.16, 0.34); head.add(eye);
    g.add(head);
  } else if (type === 'shield') {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 4, 10), mats.inkM); g.add(body);
    const sh = new THREE.Group(); sh.position.set(0, 0.1, 0.5);
    sh.add(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 24).rotateX(Math.PI / 2), mats.whiteM));
    sh.add(new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.07, 6, 28), mats.inkM));
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.05), mats.redM); bar1.position.z = 0.08;
    const bar2 = bar1.clone(); bar2.rotation.z = Math.PI / 2;
    sh.add(bar1, bar2); g.add(sh);
    g.add(eyes(0.3, 0.45).translateZ(-0.05));
  }
  return g;
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COL.paper);
  scene.fog = new THREE.Fog(COL.paper, 55, 190);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 600);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc6b2, 1.15));
  const sun = new THREE.DirectionalLight(0xffffff, 0.9); sun.position.set(0.5, 1, 0.35); scene.add(sun);

  const mats = {
    // flat paper tones per face (+x,-x,+y,-y,+z,-z): tops brightest, like lit paper
    block: [0xe6e0d2, 0xe6e0d2, 0xfffdf8, 0xcfc8b8, 0xf0ebdf, 0xf0ebdf].map(c => new THREE.MeshBasicMaterial({ color: c })),
    scribble: null,
    inkM: new THREE.MeshBasicMaterial({ color: COL.ink }),
    redM: new THREE.MeshBasicMaterial({ color: COL.red }),
    whiteM: new THREE.MeshBasicMaterial({ color: COL.white }),
    line: new LineMaterial({ color: COL.ink, linewidth: 3.2 }),
    gateOff: new THREE.MeshBasicMaterial({ color: 0xbdb6a6 }),
    gateOn: new THREE.MeshBasicMaterial({ color: COL.gold }),
    anchor: new THREE.MeshBasicMaterial({ color: COL.blue }),
    proj: new THREE.MeshBasicMaterial({ color: COL.red }),
    shadow: new THREE.MeshBasicMaterial({ color: COL.ink, transparent: true, opacity: 0.28, depthWrite: false }),
  };

  const sTex = scribbleTex();
  mats.scribble = mats.block.map((m, i) => i === 2 ? new THREE.MeshBasicMaterial({ map: sTex }) : m);
  // the void below is a giant notebook page
  const page = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshBasicMaterial({ map: pageTex(), fog: true }));
  page.material.map.repeat.set(60, 60);
  page.rotation.x = -Math.PI / 2; page.position.y = -45; scene.add(page);

  let level = null;
  const dyn = new THREE.Group(); scene.add(dyn);
  const blockViews = [], enemyViews = new Map(), anchorViews = new Map(), projPool = [];
  let gate = null, shadow = null;

  function clear() {
    for (const o of [...dyn.children]) { dyn.remove(o); o.traverse(x => x.geometry && x.geometry.dispose()); }
    blockViews.length = 0; enemyViews.clear(); anchorViews.clear(); projPool.length = 0;
  }

  function build(world) {
    clear(); level = world.level;
    world.blocks.forEach((b, i) => {
      if (b.kind === 'kill') return;
      const sz = [0, 1, 2].map(k => b.max[k] - b.min[k]);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...sz), b.kind === 'scribble' ? mats.scribble : mats.block);
      mesh.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
      const variants = sketchEdges(b.min, b.max, i + 1);
      const lines = new LineSegments2(variants[0], mats.line);
      dyn.add(mesh, lines);
      blockViews.push({ b, mesh, lines, variants });
    });
    world.enemies.forEach((e, i) => { const g = makeEnemy(e.type, i, mats); dyn.add(g); enemyViews.set(e.id, g); });
    world.anchors.forEach(a => {
      const g = new THREE.Group(); g.position.set(a.pos.x, a.pos.y, a.pos.z);
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 8, 32), mats.anchor));
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 24), mats.inkM));
      dyn.add(g); anchorViews.set(a.id, g);
    });
    const G = level.gate, gw = G.max[0] - G.min[0], gh = G.max[1] - G.min[1];
    gate = new THREE.Group(); gate.position.set((G.min[0] + G.max[0]) / 2, G.min[1], (G.min[2] + G.max[2]) / 2);
    const post = new THREE.BoxGeometry(0.3, gh, 0.3), top = new THREE.BoxGeometry(gw + 0.3, 0.3, 0.3);
    const pl = new THREE.Mesh(post, mats.gateOff), pr = new THREE.Mesh(post, mats.gateOff), pt = new THREE.Mesh(top, mats.gateOff);
    pl.position.set(-gw / 2, gh / 2, 0); pr.position.set(gw / 2, gh / 2, 0); pt.position.set(0, gh, 0);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), new THREE.MeshBasicMaterial({ color: COL.gold, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
    glow.position.y = gh / 2; glow.visible = false; glow.name = 'glow';
    const xg = new THREE.Group(); xg.name = 'x';
    for (const s of [1, -1]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, Math.hypot(gw, gh), 0.06), mats.inkM); bar.rotation.z = s * Math.atan2(gw, gh); bar.position.y = gh / 2; xg.add(bar); }
    gate.add(pl, pr, pt, glow, xg); gate.userData.parts = [pl, pr, pt];
    dyn.add(gate);
    shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20).rotateX(-Math.PI / 2), mats.shadow);
    dyn.add(shadow);
  }

  function groundBelow(pos, blocks) {
    let best = null;
    for (const b of blocks) {
      if (b.broken || b.kind === 'kill') continue;
      if (pos.x < b.min[0] || pos.x > b.max[0] || pos.z < b.min[2] || pos.z > b.max[2]) continue;
      const top = b.max[1];
      if (top <= pos.y - 0.85 && (best === null || top > best)) best = top;
    }
    return best;
  }

  function projMesh(i) {
    while (projPool.length <= i) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mats.proj);
      dyn.add(m); projPool.push(m);
    }
    return projPool[i];
  }

  function sync(world, t) {
    const frame = Math.floor(t * BOIL_FPS) % VARIANTS;
    for (const v of blockViews) {
      const vis = !v.b.broken; v.mesh.visible = vis; v.lines.visible = vis;
      if (v.lines.geometry !== v.variants[frame]) v.lines.geometry = v.variants[frame];
    }
    const pp = world.player.body.pos;
    for (const e of world.enemies) {
      const g = enemyViews.get(e.id); if (!g) continue;
      if (!e.alive) { g.visible = false; continue; }
      g.visible = true;
      g.position.set(e.pos.x, e.pos.y, e.pos.z);
      if (e.type === 'shield') g.rotation.y = e.facing;
      else {
        g.rotation.y = Math.atan2(pp.x - e.pos.x, pp.z - e.pos.z);
        const wob = Math.sin(t * 7 + e.pos.x) * 0.05; g.scale.set(1 + wob, 1 - wob, 1 + wob);
      }
    }
    const tgt = world.player.anchor;
    for (const a of world.anchors) {
      const g = anchorViews.get(a.id); g.rotation.y = t * 1.5;
      const s = tgt && tgt.id === a.id ? 1.25 + Math.sin(t * 10) * 0.08 : 1; g.scale.setScalar(s);
    }
    world.projectiles.forEach((p, i) => { const m = projMesh(i); m.visible = true; m.position.set(p.pos.x, p.pos.y, p.pos.z); });
    for (let i = world.projectiles.length; i < projPool.length; i++) projPool[i].visible = false;
    if (gate) {
      for (const m of gate.userData.parts) m.material = world.gateOpen ? mats.gateOn : mats.gateOff;
      gate.getObjectByName('glow').visible = world.gateOpen;
      gate.getObjectByName('x').visible = !world.gateOpen;
      gate.getObjectByName('glow').material.opacity = 0.2 + Math.sin(t * 5) * 0.08;
    }
    const gy = groundBelow(pp, world.blocks);
    if (gy === null) shadow.visible = false;
    else {
      shadow.visible = true; shadow.position.set(pp.x, gy + 0.02, pp.z);
      shadow.scale.setScalar(Math.max(0.35, 1 - (pp.y - 0.9 - gy) * 0.06));
    }
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    mats.line.resolution.set(w, h);
  }
  resize();
  addEventListener('resize', resize);

  return { renderer, scene, camera, build, sync, resize, render: () => renderer.render(scene, camera) };
}
