// Which weapon finishes move on their own, and how: every Epic and Legendary one does, so the higher tiers look
// alive even standing still. view/finishes.js draws them (FINISH_ANIM picks a shader animation; Newsprint's scroll
// and Living Ink's flow are its own uniforms). No three.js here, so it can be tested on its own.
export const FINISH_MOTION = {
  newsprint: 'the type scrolls along the weapon',
  goldleaf: 'a bright glint sweeps down the gold, with sparkles winking on the leaf',
  stained: 'a shaft of light travels through the panes, lighting each colour as it passes',
  living: 'ink runs down it in wet streaks',
};
/** the shader animation for a finish that has its own (0: none) */
export const FINISH_ANIM = { goldleaf: 1, stained: 2 };
