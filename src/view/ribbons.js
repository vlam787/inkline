import * as THREE from 'three';

// A ribbon: a smooth strip laid along a moving point, always turned to face the eye, that thins and fades with age.
// The speed trails (and the Mythic dragon's body) are built from these instead of rows of dots.

const MAX = 160;
const VS = `attribute float age; attribute float side; varying float vAge; varying vec2 vUv;
  void main(){ vAge = age; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FS = `uniform sampler2D map; uniform vec3 color, color2; uniform float opacity, scroll, time, hasMap, glow, wobble;
  varying float vAge; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    float a = clamp(1.0 - vAge, 0.0, 1.0);
    vec2 uv = vec2(vUv.x + time * scroll, vUv.y);
    if (wobble > 0.0) uv.y += sin(vUv.x * 40.0 + time * 9.0) * 0.08 * wobble;
    vec4 t = hasMap > 0.5 ? texture2D(map, uv) : vec4(1.0, 1.0, 1.0, 1.0 - pow(abs(vUv.y - 0.5) * 2.0, 2.0));
    vec3 c = mix(color2, color, a) * (hasMap > 0.5 ? t.rgb : vec3(1.0));
    c += glow * pow(1.0 - abs(vUv.y - 0.5) * 2.0, 6.0);
    float alpha = t.a * opacity * smoothstep(0.0, 0.25, a);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(c, alpha);
  }`;

/** opts: { life (s), width (m), map, color, color2 (aged colour), opacity, taper (0..1: how much the old end thins),
 *  scroll (texture speed along it), glow, wobble, blending, minStep (m between points), headWidth (width multiplier at the newest end) } */
export function createRibbon(scene, camera, opts = {}) {
  const o = { life: 1, width: 0.4, color: 0x0d0c0b, color2: null, opacity: 1, taper: 1, scroll: 0, glow: 0, wobble: 0, minStep: 0.12, headWidth: 1, ...opts };
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX * 2 * 3), uv = new Float32Array(MAX * 2 * 2), age = new Float32Array(MAX * 2), idx = [];
  for (let i = 0; i < MAX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('age', new THREE.BufferAttribute(age, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: o.map || null }, hasMap: { value: o.map ? 1 : 0 }, color: { value: new THREE.Color(o.color) }, color2: { value: new THREE.Color(o.color2 ?? o.color) },
      opacity: { value: o.opacity }, scroll: { value: o.scroll }, time: { value: 0 }, glow: { value: o.glow }, wobble: { value: o.wobble } },
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: o.blending ?? THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh);
  const pts = [];   // { p, t, w }
  const tan = new THREE.Vector3(), toEye = new THREE.Vector3(), side = new THREE.Vector3();
  let dist = 0;

  return {
    mesh, material: mat,
    /** add the newest point (w: width multiplier for it) */
    push(p, now, w = 1) {
      const last = pts[pts.length - 1];
      if (last && last.p.distanceTo(p) > 10) pts.length = 0;   // a respawn or a teleport: start a new ribbon
      if (last && last.p.distanceTo(p) < o.minStep) { last.p.copy(p); last.t = now; last.w = w; return; }
      if (last) dist += last.p.distanceTo(p);
      pts.push({ p: p.clone(), t: now, w, d: dist }); if (pts.length > MAX) pts.shift();
    },
    get points() { return pts; },
    update(now) {
      while (pts.length && now - pts[0].t > o.life) pts.shift();
      const n = pts.length; mat.uniforms.time.value = now;
      geo.setDrawRange(0, Math.max(0, n - 1) * 6);
      if (n < 2) return;
      for (let i = 0; i < n; i++) {
        const q = pts[i], a = (now - q.t) / o.life, prev = pts[Math.max(0, i - 1)].p, next = pts[Math.min(n - 1, i + 1)].p;
        tan.subVectors(next, prev); if (tan.lengthSq() < 1e-8) tan.set(0, 0, 1);
        toEye.subVectors(camera.position, q.p); side.crossVectors(tan, toEye).normalize();
        const head = i / (n - 1), wdt = o.width * q.w * (1 - o.taper * a) * (1 + (o.headWidth - 1) * Math.pow(head, 4)) * 0.5;
        const j = i * 2;
        pos[j * 3] = q.p.x + side.x * wdt; pos[j * 3 + 1] = q.p.y + side.y * wdt; pos[j * 3 + 2] = q.p.z + side.z * wdt;
        pos[j * 3 + 3] = q.p.x - side.x * wdt; pos[j * 3 + 4] = q.p.y - side.y * wdt; pos[j * 3 + 5] = q.p.z - side.z * wdt;
        uv[j * 2] = q.d * 0.5; uv[j * 2 + 1] = 0; uv[j * 2 + 2] = q.d * 0.5; uv[j * 2 + 3] = 1;
        age[j] = age[j + 1] = a;
      }
      geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = geo.attributes.age.needsUpdate = true;
    },
    clear() { pts.length = 0; geo.setDrawRange(0, 0); },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}
