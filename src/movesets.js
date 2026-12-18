// How each weapon swings and sounds. Pure data: the poses for each cut live in view/viewmodel.js.
//   cuts:  the single-hand cuts it picks between (never the same one twice running)
//   pair:  the cut both hands swing together (a dash kill, sometimes a kill)
//   guard: the swipe for a deflect
//   dur:   seconds a cut takes; arc: how far out in front the swing bows (m)
//   sound: the layer the audio adds on a swing and a hit

export const CUT_NAMES = ['sweep', 'diagonal', 'rising', 'backhand', 'thrust',
  'rake', 'rakeUp', 'reap', 'overhead', 'hook', 'flick', 'stab', 'twirl', 'jab', 'cross', 'uppercut', 'plunge', 'smash', 'homer'];

export const MOVESETS = {
  blade: { cuts: ['sweep', 'diagonal', 'rising', 'backhand', 'thrust'], pair: 'sweep', guard: 'diagonal', dur: 0.13, arc: 0.12, sound: 'steel' },
  claws: { cuts: ['rake', 'rakeUp', 'diagonal', 'backhand'], pair: 'rake', guard: 'rakeUp', dur: 0.09, arc: 0.08, sound: 'talon' },
  scythe: { cuts: ['reap', 'overhead', 'rising'], pair: 'reap', guard: 'overhead', dur: 0.2, arc: 0.2, sound: 'reaper' },
  karambit: { cuts: ['hook', 'flick', 'backhand', 'rising'], pair: 'hook', guard: 'flick', dur: 0.1, arc: 0.06, sound: 'hooked' },
  lightblade: { cuts: ['twirl', 'sweep', 'rising', 'diagonal'], pair: 'twirl', guard: 'sweep', dur: 0.16, arc: 0.16, sound: 'hum' },
  kunai: { cuts: ['stab', 'flick', 'thrust', 'diagonal'], pair: 'stab', guard: 'flick', dur: 0.085, arc: 0.04, sound: 'needle' },
  fists: { cuts: ['jab', 'cross', 'uppercut'], pair: 'cross', guard: 'jab', dur: 0.075, arc: 0.03, sound: 'knuckle' },
  mace: { cuts: ['smash', 'overhead', 'sweep', 'backhand'], pair: 'smash', guard: 'sweep', dur: 0.17, arc: 0.14, sound: 'mace' },
  bat: { cuts: ['homer', 'backhand', 'diagonal', 'rising'], pair: 'homer', guard: 'backhand', dur: 0.18, arc: 0.2, sound: 'bat' },
};

export const movesetOf = id => MOVESETS[id] || MOVESETS.blade;
