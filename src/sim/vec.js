export const v = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const add = (a, b) => v(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a, b) => v(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a, s) => v(a.x * s, a.y * s, a.z * s);
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = a => Math.hypot(a.x, a.y, a.z);
export const hlen = a => Math.hypot(a.x, a.z);
export const norm = a => { const l = len(a); return l > 1e-9 ? scale(a, 1 / l) : v(); };
export const fromArr = a => v(a[0], a[1], a[2]);
