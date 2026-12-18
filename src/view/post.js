import * as THREE from 'three';
import { LOOK, themeById } from '../theme.js';

// The finishing pass. The world is drawn into an off-screen image, then:
// - Speed blur (both themes): smeared toward the point you are heading for (a zoom blur that leaves the
//   middle sharp), with the red channel pulled a little further out for an ink-and-neon colour fringe.
// - Theme 2: every silhouette inked from the depth buffer (thinning out into the distance), the accent
//   colour glowing, a printed-page colour grade (inky shadows, warm paper highlights), a soft vignette
//   and a fine paper grain.
// Skipped entirely in Theme 1 when you are standing still.
export function createPost(renderer) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: rt.texture }, tDepth: { value: rt.depthTexture }, center: { value: new THREE.Vector2(0.5, 0.5) },
      blur: { value: 0 }, aberr: { value: 0 }, aspect: { value: 1 }, texel: { value: new THREE.Vector2(1, 1) },
      theme: { value: 0 }, glow: { value: 1 }, near: { value: 0.1 }, far: { value: 1000 }, time: { value: 0 }, px: { value: 1 },
      inkCol: { value: new THREE.Color(LOOK.col.postInk) }, airCol: { value: new THREE.Vector3(...LOOK.air) }, grade: { value: LOOK.grade }, fadeFrom: { value: 90 }, fadeTo: { value: 330 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform vec2 center, texel; uniform float blur, aberr, aspect, theme, glow, near, far, time, px, fadeFrom, fadeTo;
      uniform vec3 inkCol, airCol; uniform float grade; varying vec2 vUv;
      float lin(vec2 uv){ float d = texture2D(tDepth, uv).x; return near * far / (far - d * (far - near)); }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec2 d = vUv - center;
        float r = length(d * vec2(aspect, 1.0));
        vec3 c;
        if (blur > 0.01 || aberr > 0.01) {
          float k = blur * smoothstep(0.06, 0.6, r) * 0.13;
          float fr = aberr * 0.014 * smoothstep(0.1, 0.75, r);
          vec3 acc = vec3(0.0); float ws = 0.0;
          for (int i = 0; i < 14; i++) {
            float t = float(i) / 13.0, w = 1.0 - t * 0.6;
            acc.gb += texture2D(tDiffuse, vUv - d * k * t).gb * w;
            acc.r  += texture2D(tDiffuse, vUv - d * (k * t + fr)).r * w;
            ws += w;
          }
          c = acc / ws;
          c *= 1.0 - blur * 0.3 * smoothstep(0.4, 1.0, r);   // the edges close in at speed
        } else c = texture2D(tDiffuse, vUv).rgb;
        if (theme > 0.5) {
          // ink outlines where the depth jumps (relative, so near and far edges ink alike), fading with distance
          vec2 o = texel * px;
          float dc = lin(vUv), dl = lin(vUv - vec2(o.x, 0.0)), dr = lin(vUv + vec2(o.x, 0.0)), du = lin(vUv + vec2(0.0, o.y)), dd = lin(vUv - vec2(0.0, o.y));
          float dn = min(dc, min(min(dl, dr), min(du, dd)));
          float jump = (abs(dl - dc) + abs(dr - dc) + abs(du - dc) + abs(dd - dc)) / max(dn, 0.001);
          float edge = smoothstep(0.05, 0.22, jump) * (1.0 - smoothstep(fadeFrom, fadeTo, dn));
          // shade in the corners and creases: nearby surfaces that crowd this one darken it (soft occlusion)
          float occ = 0.0;
          for (int i = 0; i < 10; i++) {
            float a = float(i) * 0.6283 + 0.3, rad = (5.0 + 7.0 * fract(float(i) * 0.37)) * px * clamp(14.0 / dc, 0.35, 2.5);
            float dn2 = lin(vUv + vec2(cos(a), sin(a)) * texel * rad);
            float closer = dc - dn2;
            occ += smoothstep(0.02, 0.35, closer) * (1.0 - smoothstep(1.2, 3.0, closer));
          }
          c *= 1.0 - (occ / 10.0) * 0.55 * (1.0 - smoothstep(fadeFrom, fadeTo, dc));
          // air: near things warm, far things cool into a blue-grey haze, the sky coolest
          float air = smoothstep(8.0, 300.0, dc);
          c = mix(c * mix(vec3(1.0), vec3(1.04, 1.0, 0.95), grade), mix(c, airCol, 0.35), air);
          // the sky (and the painted skyline on it): a warm glow low down, cooling toward the top of the view
          float sky = step(far * 0.6, dc);
          c *= mix(vec3(1.0), mix(vec3(1.03, 0.95, 0.86), vec3(0.8, 0.86, 0.97), smoothstep(0.38, 1.0, vUv.y)), sky * grade);
          c = mix(c, inkCol, edge * 0.9);
          // the accent glows: gather strongly coloured light from a ring around the pixel
          if (glow > 0.5) {
            vec3 g = vec3(0.0);
            for (int i = 0; i < 12; i++) {
              float a = float(i) * 0.5236 + 0.26;
              for (int j = 1; j <= 2; j++) {
                vec3 s = texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * texel * px * (float(j) * 7.0)).rgb;
                float sat = max(s.r, max(s.g, s.b)) - min(s.r, min(s.g, s.b));
                g += s * smoothstep(0.3, 0.65, sat) / float(j);
              }
            }
            c += g / 18.0 * 0.6;
          }
          // printed-page grade: a gentle S-curve, inky blue in the shadows, warm paper in the highlights
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(c, c * c * (3.0 - 2.0 * c), 0.3 * grade);
          c = mix(c, c * vec3(0.86, 0.9, 1.08), (1.0 - smoothstep(0.0, 0.45, l)) * 0.5 * grade);
          c *= mix(vec3(1.0), vec3(1.03, 1.0, 0.94), smoothstep(0.55, 1.0, l) * grade);
          c *= 1.0 - 0.22 * smoothstep(0.45, 1.1, r);
          c += (hash(floor(vUv / texel / max(px, 1.0)) + fract(time) * 61.0) - 0.5) * 0.035;
        }
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad);
  const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  let moving = false, theme = 0;
  const t0 = performance.now();

  return {
    /** look: { blur, aberr } 0..1, center: screen uv */
    set(look, center) {
      mat.uniforms.blur.value = look.blur; mat.uniforms.aberr.value = look.aberr;
      mat.uniforms.center.value.set(center.x, center.y);
      moving = look.blur > 0.01 || look.aberr > 0.01;
    },
    /** a theme id (theme.js): Theme 1 draws plain, the rest ink their outlines; glow off on low quality */
    setTheme(id, { glow = true } = {}) { theme = themeById(id).post; mat.uniforms.theme.value = theme; mat.uniforms.glow.value = glow ? 1 : 0; },
    /** how far the outlines reach: start thinning and gone by (metres), from the fog */
    setFade(from, to) { mat.uniforms.fadeFrom.value = from; mat.uniforms.fadeTo.value = to; },
    /** draws the scene (finished as the theme and speed ask) to the screen */
    render(scene, camera) {
      if (!moving && !theme) { renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera); return; }
      renderer.getDrawingBufferSize(size);
      if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
      const u = mat.uniforms;
      u.aspect.value = size.x / Math.max(1, size.y); u.texel.value.set(1 / size.x, 1 / size.y);
      u.px.value = Math.max(1, renderer.getPixelRatio()); u.near.value = camera.near; u.far.value = camera.far;
      u.time.value = (performance.now() - t0) / 1000;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
      renderer.setRenderTarget(null); renderer.clear(); renderer.render(qScene, qCam);
    },
    get on() { return moving || !!theme; },
  };
}
