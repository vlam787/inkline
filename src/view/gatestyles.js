import * as THREE from 'three';
import { accent } from '../accent.js';
import { LOOK } from '../theme.js';
import { fmt } from './hud.js';

// Gate styles (cosmetics.js gate slot): extra parts on the finish gate that play as you cross.
// Finish Ribbon: a ribbon across the gate that snaps, its two ends swinging out and fluttering.
// Printing Press: a press head under the lintel slams down as you cross and leaves your time stamped on the gate.

function stampTex(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.translate(256, 128); g.rotate(-0.06); g.strokeStyle = g.fillStyle = accent.hex;
  g.lineWidth = 10; g.strokeRect(-230, -95, 460, 190); g.lineWidth = 3; g.strokeRect(-214, -80, 428, 160);
  g.font = '800 92px "Oxanium", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 6);
  g.globalCompositeOperation = 'destination-out';   // a worn, inked stamp
  for (let i = 0; i < 500; i++) { g.globalAlpha = Math.random() * 0.6; g.fillRect(Math.random() * 512 - 256, Math.random() * 256 - 128, 3, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** add style id's parts to a built gate (gw, gh: the opening); returns { finish(world), reset(), update(dt) } or null */
export function addGateStyle(gate, id, gw, gh) {
  if (id === 'g-ribbon') {
    // paper white with ink edges and a thin accent stripe, so it reads against any gate colour
    const rc = document.createElement('canvas'); rc.width = 256; rc.height = 32; const rg = rc.getContext('2d');
    rg.fillStyle = '#f7f5ef'; rg.fillRect(0, 0, 256, 32); rg.fillStyle = '#0d0c0b'; rg.fillRect(0, 0, 256, 4); rg.fillRect(0, 28, 256, 4);
    rg.fillStyle = accent.hex; rg.fillRect(0, 14, 256, 4);
    const rt = new THREE.CanvasTexture(rc); rt.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: rt, side: THREE.DoubleSide, depthTest: false, transparent: true });   // drawn after and over the gate's curtain
    const halves = [-1, 1].map(s => {
      const pivot = new THREE.Group(); pivot.position.set(s * gw / 2, 1.25, 0); gate.add(pivot);
      const geo = new THREE.PlaneGeometry(gw / 2, 0.42, 16, 1).translate(-s * gw / 4, 0, 0);
      const m = new THREE.Mesh(geo, mat); m.renderOrder = 30; pivot.add(m);
      const base = geo.attributes.position.array.slice();
      return { pivot, geo, base, s };
    });
    let t = -1;
    const shape = (h, k) => {   // sag in the middle, and once cut a ripple running out to the free end
      const p = h.geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = h.base[i * 3], d = Math.abs(x) / (gw / 2);   // 0 at the post, 1 at the cut end
        p.setXYZ(i, x, h.base[i * 3 + 1] + (t < 0 ? -0.08 * Math.sin(Math.PI * d * 0.5) : Math.sin(d * 9 - k * 14) * 0.12 * d * Math.exp(-k * 0.8)), t < 0 ? 0 : Math.sin(d * 7 - k * 11) * 0.25 * d * Math.exp(-k * 0.6));
      }
      p.needsUpdate = true;
    };
    halves.forEach(h => shape(h, 0));
    return {
      finish() { if (t < 0) t = 0; },
      reset() { t = -1; for (const h of halves) { h.pivot.rotation.set(0, 0, 0); shape(h, 0); } },
      update(dt) {
        if (t < 0) return; t += dt;
        for (const h of halves) {
          // swings out from its post, overshoots and settles hanging down, fluttering
          const sw = 1 - Math.exp(-t * 6) * Math.cos(t * 9);
          h.pivot.rotation.y = h.s * 1.1 * sw; h.pivot.rotation.z = -h.s * 1.25 * Math.min(1, t * 1.5);
          shape(h, t);
        }
      },
    };
  }
  if (id === 'g-press') {
    const ink = new THREE.MeshBasicMaterial({ color: LOOK.col.ink }), plate = new THREE.MeshBasicMaterial({ color: accent.num });
    const head = new THREE.Group(), top = gh + 1.3;
    head.add(new THREE.Mesh(new THREE.BoxGeometry(gw + 0.4, 0.5, 1.1), ink));
    const p = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.2, 0.08, 0.95), plate); p.position.y = -0.29; head.add(p);
    for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 8), ink); r.position.set(sx * gw * 0.3, 0.9, 0); head.add(r); }   // the screw rods
    head.position.y = top; gate.add(head);
    const stamp = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(gw * 0.8, 4.2), Math.min(gw * 0.4, 2.1)), new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    stamp.position.set(0, (gh + 1.6) / 2, 0.06); stamp.visible = false; gate.add(stamp);
    let t = -1, text = '';
    return {
      finish(world) { if (t >= 0) return; t = 0; text = fmt(world.result?.time ?? world.time ?? 0); },
      reset() { t = -1; head.position.y = top; stamp.visible = false; },
      update(dt) {
        if (t < 0) return; t += dt;
        // slam down fast, hold, lift back slowly; the stamp is on the gate once it lifts
        const k = t < 0.09 ? t / 0.09 : t < 0.3 ? 1 : Math.max(0, 1 - (t - 0.3) / 0.6);
        head.position.y = top - k * (top - 0.6);
        if (t >= 0.09 && !stamp.visible) { stamp.material.map?.dispose(); stamp.material.map = stampTex(text); stamp.material.needsUpdate = true; stamp.visible = true; }
      },
      get stampText() { return text; },
    };
  }
  return null;
}
