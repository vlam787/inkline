// How strong the speed effects are (motion blur, colour fringe, speed lines), from how fast it feels.
// Pure, so it can be tested; the drawing lives in post.js and speedlines.js.

/** how hard each action kicks the effects (0..1), fading over about a third of a second */
export const BURST = { dash: 1, grapple: 0.6, strike: 0.45, slam: 0.5, kill: 0.25 };

const clamp01 = v => Math.max(0, Math.min(1, v));
/** state: { speedK 0..1, burst 0..1 }; settings: { motionBlur 0..1, speedLines bool } */
export function speedLook({ speedK, burst }, settings) {
  const sp = Math.pow(clamp01((speedK - 0.15) / 0.85), 1.5), b = clamp01(burst), mb = clamp01(settings.motionBlur ?? 0);
  return {
    blur: clamp01(sp * 0.5 + b * 0.55) * mb,
    lines: settings.speedLines ? clamp01(sp * 0.75 + b * 0.6) : 0,
    aberr: clamp01(sp * 0.3 + b * 0.8) * mb,
  };
}

/** Where the blur pulls toward, in screen uv (0..1), from the projected direction of travel (NDC; z > 1 = behind). */
export function vanishPoint(ndc) {
  if (!(ndc.z < 1) || !Number.isFinite(ndc.x) || !Number.isFinite(ndc.y)) return { x: 0.5, y: 0.5 };
  const c = v => Math.round(Math.max(0.15, Math.min(0.85, (v + 1) / 2)) * 1e6) / 1e6;
  return { x: c(ndc.x), y: c(ndc.y) };
}
