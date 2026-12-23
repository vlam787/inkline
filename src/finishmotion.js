// Which weapon finishes move on their own, and how: every Epic, Legendary and Mastery one does, so the higher tiers look
// alive even standing still. view/finishes.js draws them (FINISH_ANIM picks a shader animation; Newsprint's scroll
// and Living Ink's flow are its own uniforms). No three.js here, so it can be tested on its own.
export const FINISH_MOTION = {
  newsprint: 'the type scrolls along the weapon',
  goldleaf: 'a bright glint sweeps down the gold, with sparkles winking on the leaf',
  stained: 'a shaft of light travels through the panes, lighting each colour as it passes',
  living: 'ink runs down it in wet streaks',
  'm-blade': 'the ink flows down the blade',
  'm-claws': 'a pulse of light runs along the claw lines',
  'm-scythe': 'moonlight drifts down the crescent and motes twinkle in it',
  'm-karambit': 'the spiral slowly turns',
  'm-lightblade': 'a rainbow sweeps along the edge',
  'm-kunai': 'the paper drifts and flutters as if in a breeze',
  'm-fists': 'a blue-white sheen rolls up the iron bands',
  'm-mace': 'ring waves shimmer out through the bronze',
  'm-bat': 'the red seams pulse and the chalk glints',
};
/** the shader animation for a finish that has its own (0: none) */
export const FINISH_ANIM = { goldleaf: 1, stained: 2, 'm-claws': 3, 'm-scythe': 4, 'm-karambit': 5, 'm-lightblade': 6, 'm-kunai': 7, 'm-fists': 8, 'm-mace': 9, 'm-bat': 10 };
