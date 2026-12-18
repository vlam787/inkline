// Every tuning number in one place. v2 "faster" tune: run 14 m/s, snappier jumps, harder momentum.
export const TUNE = {
  coyote: 0.1,            // s
  jumpBuffer: 0.12,       // s
  groundSpeed: 14,        // m/s
  strikeRange: 14,        // m
  strikeConeDeg: 30,      // aim assist around the crosshair
  lungeTime: 0.12,        // s, for targets up to lungeTime*lungeMaxSpeed away
  lungeMaxSpeed: 55,      // m/s; longer lunges take longer so they read as a dash
  hitStop: 0.05,          // s
  strikeMinSpeed: 16,     // m/s after a kill
  strikePop: 7,           // m/s upward after a kill
  strikeMaxExit: 28,      // m/s: a kill carries you along the strike line, never faster than this
  strikeMaxUp: 17,        // m/s: most a kill can throw you upward (about 4 m of height)
  mantleHeight: 1.7,      // m: an edge this far above your feet pulls you up onto it
  bonusTime: 0.5,         // s taken off the clock for a bonus kill
  whiffCooldown: 0.3,     // s
  maxInk: 3,
  dashTime: 0.18,         // s
  dashSpeed: 35,          // m/s
  dashChainWindow: 0.4,   // s after a dash or strike in which another dash counts as a chain
  dashChainBonus: 2,      // m/s added by each chained dash
  dashMaxSpeed: 42,       // m/s: chained dashes stop adding here
  dashTaper: 0.4,         // share of the speed above a normal dash that eases off during the dash
  overspeedBleed: 0.22,   // s: after a dash, speed above a normal dash fades with this time constant
  dashHitRadius: 1.5,     // m: a dash knocks out any enemy this close
  slamRadius: 3,          // m
  slamSpeed: 50,          // m/s downward
  grappleRange: 28,       // m
  grappleConeDeg: 30,
  grappleSpeed: 36,
  scribblerPeriod: 2,     // s
  scribblerRange: 30,     // m
  projectileSpeed: 10,
  gravity: 36,
  jumpVel: 12.5,
  airJumpVel: 13.5,
  groundAccel: 130,
  airAccel: 60,
  friction: 8,            // how fast speed above a run bleeds off on the ground
  bodyHalf: { x: 0.3, y: 0.9, z: 0.3 },
  step: 1 / 120,
  maxFrame: 1 / 20,
};
