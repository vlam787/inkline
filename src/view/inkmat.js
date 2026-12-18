import * as THREE from 'three';
import { accent } from '../accent.js';

// Liquid ink: near-black, a pale rim where the surface turns away from you, a soft moving sheen,
// and (optionally) a slow wobble in the surface so it reads as liquid rather than plastic.
const shared = { time: { value: 0 } };
export const tickInk = t => { shared.time.value = t; };

const NOISE = `
  vec3 h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) * 2.0 - 1.0; }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(dot(h3(i), f), dot(h3(i + vec3(1,0,0)), f - vec3(1,0,0)), u.x),
                   mix(dot(h3(i + vec3(0,1,0)), f - vec3(0,1,0)), dot(h3(i + vec3(1,1,0)), f - vec3(1,1,0)), u.x), u.y),
               mix(mix(dot(h3(i + vec3(0,0,1)), f - vec3(0,0,1)), dot(h3(i + vec3(1,0,1)), f - vec3(1,0,1)), u.x),
                   mix(dot(h3(i + vec3(0,1,1)), f - vec3(0,1,1)), dot(h3(i + vec3(1,1,1)), f - vec3(1,1,1)), u.x), u.y), u.z); }`;

/**
 * opts.wobble: surface wobble in local units (0 = rigid). opts.rim: rim light strength.
 * opts.fog: true to fade to the world fog (pass fogColor/near/far). opts.tint: base colour.
 */
export function makeInkMaterial(opts = {}) {
  const { wobble = 0, rim = 0.5, fog = false, tint = 0x0d0c0b, rimColor = 0xf3efe6, fogColor = 0xe8e6e1, fogNear = 60, fogFar = 260, freq = 3.0 } = opts;
  return new THREE.ShaderMaterial({
    uniforms: {
      time: shared.time, wobble: { value: wobble }, freq: { value: freq }, rim: { value: rim },
      tint: { value: new THREE.Color(tint) }, rimColor: { value: new THREE.Color(rimColor) },
      fogColor: { value: new THREE.Color(fogColor) }, fogNear: { value: fogNear }, fogFar: { value: fog ? fogFar : 1e9 },
    },
    vertexShader: `uniform float time, wobble, freq; varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec3 vL;
      ${NOISE}
      void main(){
        vec3 p = position;
        if (wobble > 0.0) p += normal * n3(position * freq + vec3(0.0, time * 0.9, time * 0.6)) * wobble;
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vL = position;
        vec4 mv = viewMatrix * w; vV = -mv.xyz;
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float time, rim, fogNear, fogFar; uniform vec3 tint, rimColor, fogColor;
      varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec3 vL;
      ${NOISE}
      void main(){
        vec3 n = normalize(vN), v = normalize(vV);
        float f = pow(1.0 - max(dot(n, v), 0.0), 3.5);
        // a soft sheen that slides over the surface
        float sheen = smoothstep(0.55, 0.95, n3(vL * 4.0 + vec3(time * 0.4, 0.0, time * 0.25)) * 0.5 + 0.5) * 0.07;
        float spec = pow(max(dot(reflect(-v, n), normalize(vec3(-0.3, 0.8, 0.5))), 0.0), 40.0) * 0.45;
        vec3 c = tint + rimColor * (f * rim + sheen + spec);
        c = mix(c, fogColor, smoothstep(fogNear, fogFar, length(cameraPosition - vW)));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Flat glowing accent (the only colour in the world): vermilion red, unaffected by light. */
export const makeGlow = (color = accent.num) => new THREE.MeshBasicMaterial({ color, fog: false });
