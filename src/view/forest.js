import * as THREE from 'three';
import { COL } from './scene.js';
import { cityLayout, wrapZ, CITY_SPAN, courseGrid } from './citylayout.js';

// GRASSLINE's world around the course, in place of the city: giant trees standing where the towers would
// (round canopies and tall pines in a few greens), bushes at their feet, and leaves drifting down past the
// course. It wraps along z around the player like the city, so the forest never ends.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createForest(scene, { fogNear = 70, fogFar = 560 } = {}) {
  const spots = cityLayout(11, 190);
  const root = new THREE.Group(); scene.add(root);
  const fogged = c => new THREE.MeshBasicMaterial({ color: c, fog: true });
  const bark = fogged(COL.side), shades = [0x4f7f2f, 0x5f9438, 0x3f6a28, 0x76a845].map(fogged), pineMat = fogged(0x2f5a2a);
  // canopies get a little light from above: a vertex-coloured gradient baked into the geometry
  const shadeGeo = geo => {
    const p = geo.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const k = 0.72 + 0.28 * Math.max(0, p.getY(i) / 1.2 + 0.4); c.set([k, k, k], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
  };
  for (const m of [...shades, pineMat]) m.vertexColors = true;
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 1, 7).translate(0, 0.5, 0);
  const blobGeo = shadeGeo(new THREE.IcosahedronGeometry(1, 1));
  const pineGeo = shadeGeo(new THREE.ConeGeometry(1, 1, 8).translate(0, 0.5, 0));
  const pines = spots.filter(s => s.seed < 0.3), broad = spots.filter(s => s.seed >= 0.3);
  const trunks = new THREE.InstancedMesh(trunkGeo, bark, spots.length);
  const blobs = shades.map(m => new THREE.InstancedMesh(blobGeo, m, broad.length * 3));
  const pineMesh = new THREE.InstancedMesh(pineGeo, pineMat, pines.length * 3);
  const bushes = new THREE.InstancedMesh(blobGeo, shades[2], spots.length * 2);
  for (const m of [trunks, ...blobs, pineMesh, bushes]) { m.frustumCulled = false; root.add(m); }

  // falling leaves: points drifting down and sideways around the camera
  const N = reduced ? 0 : 260, lPos = new Float32Array(N * 3), lSeed = new Float32Array(N);
  for (let i = 0; i < N; i++) { lPos.set([(Math.random() - 0.5) * 120, Math.random() * 60, (Math.random() - 0.5) * 160], i * 3); lSeed[i] = Math.random(); }
  const lGeo = new THREE.BufferGeometry(); lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
  const leafTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
    g.fillStyle = '#7fae3e'; g.beginPath(); g.ellipse(16, 16, 13, 6, 0.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3f6a22'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(6, 22); g.lineTo(26, 10); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const leafMat = new THREE.PointsMaterial({ map: leafTex, size: 0.7, transparent: true, alphaTest: 0.3, depthWrite: false, fog: true });
  const leaves = new THREE.Points(lGeo, leafMat); leaves.frustumCulled = false; root.add(leaves);
  const base = new THREE.Vector3();

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  // a tree that would stand on the course (its crown and bushes included) is left out (see courseGrid)
  let onCourse = () => false, off = false;
  const place = (mesh, i, x, y, z, sx, sy, sz) => { m4.compose(v.set(x, y, z), q, off ? sc.set(0, 0, 0) : sc.set(sx, sy, sz)); mesh.setMatrixAt(i, m4); };
  const reach = s => s.w * 0.55 * 2.4;   // how wide a tree spreads, crown and bushes, at most
  return {
    clearFor(blocks) { onCourse = courseGrid(blocks); },
    update(cam, t) {
      const counts = shades.map(() => 0);
      spots.forEach((s, i) => {
        const z = wrapZ(s.z, cam.z), h = s.h * 0.8, w = s.w * 0.55, foot = -50;
        off = onCourse(s.x, z, reach(s), reach(s));
        place(trunks, i, s.x, foot, z, w * 0.35, h * 0.62, w * 0.35);
        place(bushes, i * 2, s.x + w * 0.9, foot + 46, z + w * 0.4, w * 0.6, w * 0.4, w * 0.6);
        place(bushes, i * 2 + 1, s.x - w * 0.8, foot + 46, z - w * 0.5, w * 0.5, w * 0.35, w * 0.5);
      });
      broad.forEach((s, i) => {
        const z = wrapZ(s.z, cam.z), h = s.h * 0.8, w = s.w * 0.55, top = -50 + h * 0.62;
        off = onCourse(s.x, z, reach(s), reach(s));
        for (let k = 0; k < 3; k++) {
          const sh = (i + k) % shades.length, j = counts[sh]++;
          const ox = Math.sin(i * 3.1 + k * 2.1) * w * 0.7, oz = Math.cos(i * 1.7 + k * 2.6) * w * 0.7, r = w * (1.4 - k * 0.25);
          place(blobs[sh], j, s.x + ox, top + k * w * 0.55, z + oz, r, r * 0.8, r);
        }
      });
      shades.forEach((_, sh) => { blobs[sh].count = counts[sh]; blobs[sh].instanceMatrix.needsUpdate = true; });
      pines.forEach((s, i) => {
        const z = wrapZ(s.z, cam.z), h = s.h * 0.9, w = s.w * 0.6;
        off = onCourse(s.x, z, reach(s), reach(s));
        for (let k = 0; k < 3; k++) place(pineMesh, i * 3 + k, s.x, -50 + h * (0.3 + k * 0.2), z, w * (1.3 - k * 0.3), h * 0.35, w * (1.3 - k * 0.3));
      });
      off = false;
      for (const m of [trunks, pineMesh, bushes]) m.instanceMatrix.needsUpdate = true;
      // leaves: fall, sway, and wrap round the camera
      if (N) {
        base.set(cam.x, cam.y, cam.z);
        for (let i = 0; i < N; i++) {
          const k = i * 3, sd = lSeed[i];
          let x = lPos[k] + Math.sin(t * (0.6 + sd) + sd * 9) * 0.03, y = lPos[k + 1] - (0.9 + sd * 0.8) / 60, z = lPos[k + 2];
          if (y < base.y - 25) y += 60;
          if (y > base.y + 40) y -= 60;
          if (z > base.z + 30) z -= 160; else if (z < base.z - 130) z += 160;
          if (x > base.x + 60) x -= 120; else if (x < base.x - 60) x += 120;
          lPos[k] = x; lPos[k + 1] = y; lPos[k + 2] = z;
        }
        lGeo.attributes.position.needsUpdate = true;
      }
    },
    resize() {},
    span: CITY_SPAN,
  };
}
