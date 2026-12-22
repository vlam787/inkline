// The stage reel's motion, as numbers (no screen): it starts fast and eases to a stop on the landing slot, with a
// tick each time a slot passes the marker, so the clicks spread out as it slows. A unanimous vote spins for a second.
const ease = u => 1 - Math.pow(1 - u, 3);   // fast start, long soft stop

/** slots: how many; land: the slot it stops on; quick: the one-second spin. { durationMs, tickTimes, at(ms) -> slot position } */
export function reelSchedule(slots, land, quick) {
  const durationMs = quick ? 1000 : 6000;
  const tickTimes = [];
  for (let k = 1; k <= land; k++) tickTimes.push((1 - Math.cbrt(1 - k / land)) * durationMs);
  const at = ms => (ms <= 0 ? 0 : ms >= durationMs ? land : land * ease(ms / durationMs));
  return { durationMs, tickTimes, at, slots };
}
