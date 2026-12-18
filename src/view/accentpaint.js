import * as THREE from 'three';

/**
 * Repaint everything drawn in the old accent colour in the new one: any material colour (or shader colour)
 * equal to the old accent, in these scenes and in these extra materials (ones not in a scene right now).
 * Canvas textures repaint themselves (they listen to the accent).
 */
export function repaintMaterials(roots, mats, wasHex, nowHex) {
  const was = new THREE.Color(wasHex).getHex(), now = new THREE.Color(nowHex), seen = new Set();
  const fix = m => {
    if (!m || seen.has(m)) return; seen.add(m);
    for (const k of ['color', 'emissive']) if (m[k]?.isColor && m[k].getHex() === was) m[k].copy(now);
    if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u?.value?.isColor && u.value.getHex() === was) u.value.copy(now);
  };
  for (const r of roots) r?.traverse(o => { for (const m of [].concat(o.material || [])) fix(m); });
  for (const m of mats) fix(m);
}
