import * as THREE from 'three';

// Speed blur: the world is drawn into an off-screen image, then smeared toward the point you are heading
// for (a zoom blur that leaves the middle sharp), with the red channel pulled a little further out for an
// ink-and-neon colour fringe. Skipped entirely when the effect is off or you are standing still.
export function createPost(renderer) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const mat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: rt.texture }, center: { value: new THREE.Vector2(0.5, 0.5) }, blur: { value: 0 }, aberr: { value: 0 }, aspect: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 center; uniform float blur, aberr, aspect; varying vec2 vUv;
      void main(){
        vec2 d = vUv - center;
        float r = length(d * vec2(aspect, 1.0));
        float k = blur * smoothstep(0.06, 0.6, r) * 0.13;
        float fr = aberr * 0.014 * smoothstep(0.1, 0.75, r);
        vec3 acc = vec3(0.0); float ws = 0.0;
        for (int i = 0; i < 14; i++) {
          float t = float(i) / 13.0, w = 1.0 - t * 0.6;
          acc.gb += texture2D(tDiffuse, vUv - d * k * t).gb * w;
          acc.r  += texture2D(tDiffuse, vUv - d * (k * t + fr)).r * w;
          ws += w;
        }
        vec3 c = acc / ws;
        c *= 1.0 - blur * 0.3 * smoothstep(0.4, 1.0, r);   // the edges close in at speed
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad);
  const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  let on = false;

  return {
    /** look: { blur, aberr } 0..1, center: screen uv */
    set(look, center) {
      mat.uniforms.blur.value = look.blur; mat.uniforms.aberr.value = look.aberr;
      mat.uniforms.center.value.set(center.x, center.y);
      on = look.blur > 0.01 || look.aberr > 0.01;
    },
    /** draws the scene (blurred if the effect is on) to the screen */
    render(scene, camera) {
      if (!on) { renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera); return; }
      renderer.getDrawingBufferSize(size);
      if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
      mat.uniforms.aspect.value = size.x / Math.max(1, size.y);
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
      renderer.setRenderTarget(null); renderer.clear(); renderer.render(qScene, qCam);
    },
    get on() { return on; },
  };
}
