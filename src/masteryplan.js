// When a Mastery finish shows itself, and what each one shows: earned looks, so each is as loud as a Legendary,
// on every slash (hit or miss) and bigger on a kill, each with its own sound. Deflects play nothing: they are rare.
// view/masteryfx.js draws these, view/audio.js plays them. No three.js here, so it can be tested on its own.

/** each Mastery's slash, kill and sound, by name (masteryfx.js and audio.js key on the item id) */
export const MASTERY_SHOWS = {
  'm-blade': { slash: 'a wet brush stroke of accent ink, dripping', kill: 'an ink circle splashed round the enemy', sound: 'wet brush and splat' },
  'm-claws': { slash: 'three glowing claw gashes raked across the view', kill: 'five gashes crossed through the enemy', sound: 'triple rasp' },
  'm-scythe': { slash: 'a moon-white crescent that hangs and glows', kill: 'a full moon rising behind the enemy', sound: 'air and glass chime' },
  'm-karambit': { slash: 'an ink spiral coiling off the cut', kill: 'a spiral that winds into the enemy and snaps', sound: 'rising metal zing' },
  'm-lightblade': { slash: 'a fan of rainbow beams', kill: 'a burst of rainbow rays and sparkles', sound: 'light sweep and shimmer' },
  'm-kunai': { slash: 'paper darts launched off the cut', kill: 'a flock of paper planes swirling up', sound: 'paper flick and whistle' },
  'm-fists': { slash: 'a shockwave ring of iron ink', kill: 'an impact ring and flying iron shards', sound: 'deep thud and clank' },
  'm-mace': { slash: 'golden rings of sound', kill: 'a ghostly bell swinging and ringing', sound: 'bell' },
  'm-bat': { slash: 'a chalk-white ball streaking off', kill: 'a home run rocketing away with a crack of light', sound: 'wooden crack' },
};

/** which moment of a Mastery an event is: 'swing' on any slash, 'kill' on a kill, null otherwise */
export function masteryMoment(type, finish) {
  if (!finish || !MASTERY_SHOWS[finish]) return null;
  if (type === 'kill') return 'kill';
  return type === 'strike' || type === 'whiff' || type === 'pierce' ? 'swing' : null;
}

/** the tilt of a slash across the view, in radians: the right hand cuts down to the left, the left hand mirrors.
 *  r in 0..1 adds a little variety */
export const slashTilt = (side, r = Math.random()) => (side === 'L' ? -1 : 1) * (0.45 + r * 0.3);
