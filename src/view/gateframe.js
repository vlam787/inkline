/**
 * How to draw an exit gate: its opening's width and height, and the turn (about y) that makes its EXIT sign
 * face you as you run in. `gate.face` is the way you run through it, as (x, z); the gate's box is thin
 * along that way and wide across it. A gate with no `face` is taken to be run through northward (-z).
 */
export function gateFrame(gate) {
  const [fx, fz] = gate.face || [0, -1];
  const dx = gate.max[0] - gate.min[0], dz = gate.max[2] - gate.min[2];
  return {
    width: Math.max(dx, dz),
    height: gate.max[1] - gate.min[1],
    angle: Math.atan2(-fx, -fz),   // a plane facing +z, turned to face back down the way you come
    centre: [(gate.min[0] + gate.max[0]) / 2, gate.min[1], (gate.min[2] + gate.max[2]) / 2],
  };
}
