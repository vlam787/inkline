// Every tuning number in one place. Spec-pinned values are marked (spec).
export const TUNE = {
  coyote: 0.1,            // (spec) s
  jumpBuffer: 0.12,       // (spec) s
  groundSpeed: 10,        // (spec) m/s
  strikeRange: 12,        // (spec) m
  strikeConeDeg: 35,      // (spec)
  lungeTime: 0.12,        // (spec) s, for targets up to lungeTime*lungeMaxSpeed away
  lungeMaxSpeed: 40,      // m/s; longer lunges take longer so the camera can follow
  hitStop: 0.06,          // (spec) s
  strikeMinSpeed: 12,     // (spec) m/s after a kill
  strikePop: 6,           // (spec) m/s upward after a kill
  whiffCooldown: 0.35,    // (spec) s
  maxInk: 3,              // (spec)
  dashTime: 0.18,         // (spec) s
  dashSpeed: 25,          // (spec) m/s
  slamRadius: 3,          // (spec) m
  slamSpeed: 40,          // m/s downward
  grappleRange: 25,       // (spec) m
  grappleConeDeg: 30,
  grappleSpeed: 28,
  scribblerPeriod: 2,     // (spec) s
  scribblerRange: 30,     // (spec) m
  projectileSpeed: 9,
  gravity: 32,
  jumpVel: 11,
  airJumpVel: 12,
  groundAccel: 90,
  airAccel: 40,
  friction: 12,
  bodyHalf: { x: 0.3, y: 0.9, z: 0.3 },
  step: 1 / 120,
  maxFrame: 1 / 20,
};
