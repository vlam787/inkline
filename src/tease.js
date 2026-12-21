// Box teases: sometimes the crate's glow plays with you before it bursts. Only the show changes: the item was
// already rolled (and saved) before the crate starts shaking, so a tease never changes what you get or the odds.
//   up:   the last shake glows a lower tier, then surges to the real one
//   down: the last shake glows a higher tier, then fizzles down to the real one
//   dark: no glow at all, until it bursts in its real colour
// A plan: shakes = what glows on each of the three shakes (null = nothing, 'white', or a tier), and turn = the
// tier it changes to after the last shake (null = it already shows the real one).

export const TIER_ORDER = ['common', 'rare', 'epic', 'legendary'];
export const TEASE_CHANCE = 0.25;

const KINDS = {
  common: ['down'],
  rare: ['up', 'down'],
  epic: ['up', 'down', 'dark'],
  legendary: ['up', 'dark'],
};

export function teasePlan(tier, rng = Math.random) {
  const kinds = KINDS[tier];
  if (!kinds || rng() >= TEASE_CHANCE) return { kind: 'none', shakes: ['white', 'white', tier], turn: null };
  const kind = kinds[Math.min(kinds.length - 1, Math.floor(rng() * kinds.length))];
  if (kind === 'dark') return { kind, shakes: [null, null, null], turn: tier };
  const i = TIER_ORDER.indexOf(tier);
  const pool = kind === 'up' ? TIER_ORDER.slice(0, i) : TIER_ORDER.slice(i + 1);
  const shown = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  return { kind, shakes: ['white', 'white', shown], turn: tier };
}
