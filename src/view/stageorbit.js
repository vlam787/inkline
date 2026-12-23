// The 3D half of the stage peek (view/stagepeek.js loads this the first time a peek opens): one small renderer
// on one shared canvas, and each stage built once as a cheap model (all its blocks in one instanced mesh, all
// their outlines in one line set). The camera opens on the overview, swoops down and circles the stage
// (stagemap.js's orbitPose). It only renders while the peek is open.
import * as THREE from 'three';
import { LOOK } from '../theme.js';
import { stageAxis, stageBounds, orbitPose } from '../stagemap.js';

const FOV = 34, NEAR = 0.5;
const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];

export function createStageOrbit(canvas, w, h, accent) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(w, h, false);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(LOOK.col.fog);
  const camera = new THREE.PerspectiveCamera(FOV, w / h, NEAR, 2000);
  scene.add(new THREE.HemisphereLight(0xffffff, LOOK.col.under, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(0.5, 1, 0.3); scene.add(sun);

  const red = new THREE.Color(accent || '#e0301e');
  const M = {
    top: new THREE.MeshLambertMaterial({ color: LOOK.col.top }),
    weak: new THREE.MeshLambertMaterial({ color: LOOK.col.wash, transparent: true, opacity: 0.7 }),
    edge: new THREE.LineBasicMaterial({ color: LOOK.col.ink }),
    enemy: new THREE.MeshBasicMaterial({ color: red }),
    bonus: new THREE.MeshBasicMaterial({ color: LOOK.col.bonus }),
    ink: new THREE.MeshBasicMaterial({ color: LOOK.col.ink }),
    gate: new THREE.MeshBasicMaterial({ color: red, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
    gateEdge: new THREE.LineBasicMaterial({ color: red }),
    grid: null,
  };
  const unit = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.SphereGeometry(1, 10, 8), ring = new THREE.TorusGeometry(0.9, 0.22, 6, 14);
  const models = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();

  function boxes(list, mat) {
    const mesh = new THREE.InstancedMesh(unit, mat, Math.max(1, list.length)); mesh.count = list.length;
    list.forEach((b, i) => {
      v.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
      s.set(Math.max(0.05, b.max[0] - b.min[0]), Math.max(0.05, b.max[1] - b.min[1]), Math.max(0.05, b.max[2] - b.min[2]));
      mesh.setMatrixAt(i, m4.compose(v, q.identity(), s));
    });
    return mesh;
  }
  function edgesOf(list) {
    const pos = new Float32Array(list.length * 72); let k = 0;
    for (const b of list) {
      const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max;
      const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
      for (const [a, d] of E) { pos.set(c[a], k); pos.set(c[d], k + 3); k += 6; }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.LineSegments(g, M.edge);
  }
  function ramp(r) {
    const lo = Math.min(r.y0, r.y1) - 1, ys = [r.y0, r.y0, r.y1, r.y1];
    const P = [...r.corners.map((c, i) => [c[0], ys[i], c[1]]), ...r.corners.map(c => [c[0], lo, c[1]])];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0]);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: LOOK.col.top, side: THREE.DoubleSide }));
    const grp = new THREE.Group(); grp.add(mesh, new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), M.edge));
    return grp;
  }

  function build(level) {
    const g = new THREE.Group();
    const weak = level.blocks.filter(b => b.kind === 'scribble' || b.kind === 'crack'), solid = level.blocks.filter(b => !weak.includes(b));
    g.add(boxes(solid, M.top), boxes(weak, M.weak), edgesOf(level.blocks));
    for (const r of level.ramps || []) g.add(ramp(r));
    // enemies: red balls (bonus ones gold), each a touch bigger than life so they read from far away
    const dot = (list, mat, size) => {
      const mesh = new THREE.InstancedMesh(ball, mat, Math.max(1, list.length)); mesh.count = list.length;
      list.forEach((e, i) => mesh.setMatrixAt(i, m4.compose(v.set(...e.pos), q.identity(), s.setScalar(size))));
      return mesh;
    };
    g.add(dot(level.enemies.filter(e => !e.bonus), M.enemy, 0.9), dot(level.enemies.filter(e => e.bonus), M.bonus, 0.7));
    for (const a of level.anchors || []) { const o = new THREE.Mesh(ring, M.ink); o.position.set(...a.pos); o.lookAt(o.position.x, o.position.y, o.position.z + 1); g.add(o); }
    // the gate: a red glassy slab with a red outline
    const gt = level.gate, gb = boxes([gt], M.gate); g.add(gb);
    const ge = edgesOf([gt]); ge.material = M.gateEdge; g.add(ge);
    // the start: a short ink post
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 3, 6), M.ink); post.position.set(level.spawn[0], level.spawn[1] + 0.6, level.spawn[2]); g.add(post);
    // a faint grid far below, so the turn reads even where the course is plain
    const B = stageBounds(level), size = Math.ceil(B.radius * 2.6 / 10) * 10;
    const grid = new THREE.GridHelper(size, size / 10, LOOK.col.side, LOOK.col.side);
    grid.material.transparent = true; grid.material.opacity = 0.18; grid.position.set(B.center[0], B.minY - 6, B.center[2]);
    g.add(grid);
    return { group: g, bounds: B, axis: stageAxis(level) };
  }

  let cur = null, raf = 0, t0 = 0;
  function frame(t) {
    const { bounds: B, axis } = cur, p = orbitPose(t);
    // the overview side: the camera on the course's +v side, so the run goes left to right like the flat map
    const yaw = Math.atan2(Math.cos(axis), -Math.sin(axis)) + p.az, el = p.el * Math.PI / 180;
    const hfov = 2 * Math.atan(Math.tan(FOV * Math.PI / 360) * camera.aspect), d = B.radius / Math.tan(hfov / 2) * 1.0;
    camera.position.set(B.center[0] + Math.cos(yaw) * Math.cos(el) * d, B.center[1] + Math.sin(el) * d, B.center[2] + Math.sin(yaw) * Math.cos(el) * d);
    camera.lookAt(B.center[0], B.center[1], B.center[2]);
    camera.near = Math.max(NEAR, d - B.radius * 1.5); camera.far = d + B.radius * 3; camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  const loop = now => { raf = requestAnimationFrame(loop); frame((now - t0) / 1000); };

  return {
    /** show a stage; still = one frame at the end of the swoop, no turning (reduced motion) */
    show(level, still = false) {
      let m = models.get(level.id);
      if (!m) { m = build(level); models.set(level.id, m); }
      if (cur !== m) { if (cur) scene.remove(cur.group); scene.add(m.group); cur = m; }
      cancelAnimationFrame(raf);
      if (still) frame(2.4);
      else { t0 = performance.now(); frame(0); raf = requestAnimationFrame(loop); }
    },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    get running() { return !!raf; },
  };
}
