// The ink ring around the crosshair: one arc per ink charge, the first at the top, going clockwise.

/** SVG path data for `count` arcs of radius r around (c, c), with `gapDeg` degrees between neighbours. */
export function inkArcs(count, r, gapDeg, c) {
  const span = 360 / count, f = v => v.toFixed(2);
  const pt = deg => { const a = deg * Math.PI / 180; return [c + r * Math.sin(a), c - r * Math.cos(a)]; };
  const out = [];
  for (let i = 0; i < count; i++) {
    const a0 = i * span + gapDeg / 2, a1 = (i + 1) * span - gapDeg / 2;
    const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
    out.push(`M${f(x0)} ${f(y0)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${f(x1)} ${f(y1)}`);
  }
  return out;
}
