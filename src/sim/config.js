// Every tuning number in one place. v2 "faster" tune: run 14 m/s, snappier jumps, harder momentum.
export const TUNE = {
  coyote: 0.1,            // s
  jumpBuffer: 0.12,       // s
  groundSpeed: 14,        // m/s
  strikeRange: 17,        // m, at every aim-assist level
  strikeConeDeg: 30,      // aim assist around the crosshair
  lungeTime: 0.12,        // s, for targets up to lungeTime*lungeMaxSpeed away
  lungeMaxSpeed: 55,
  strikeMaxTurn: 100,     // deg: a kill turns you fully toward an enemy up to this far off your heading (round a corner)…
  strikeNoTurn: 120,      // deg: …fading to no turn at all for one this far round, behind you: you never get flung back
  strikeKeepHeading: 4,   // m/s: faster than this, a strike keeps (most of) your heading      // m/s; longer lunges take longer so they read as a dash
  hitStop: 0.05,          // s
  strikeMinSpeed: 16,     // m/s after a kill
  strikePop: 7,           // m/s upward after a kill
  strikeMaxExit: 28,      // m/s: a kill carries you along the strike line, never faster than this
  strikeMaxUp: 17,        // m/s: most a kill can throw you upward (about 4 m of height)
  mantleHeight: 1.7,      // m: an edge this far above your feet pulls you up onto it
  mantleMinDepth: 0.9,   // m: a top thinner than this (a course's 0.6 m edge wall) can't be mantled; 1 m climbing walls can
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
  stompRadius: 1.2,       // m: land this close to a Carapace's crown (across) to stomp it
  crownHeight: 0.55,      // m above a Carapace's centre: the top of its crown
  stompBounce: 13,        // m/s up after a stomp
  crackSpeed: 24,         // m/s: hitting a cracked wall this fast (or mid-dash) smashes it
  slamRadius: 3,          // m
  slamSpeed: 50,          // m/s downward
  grappleRange: 28,       // m: the hook flies this far (rings or any solid surface)
  grappleConeDeg: 30,     // rings inside this cone win over the surface under the crosshair
  grappleCooldown: 0.4,   // s after the rope is let go before the hook fires again (the hook is free: no Ink)
  grappleYank: 8,         // m/s toward the hook the moment it catches
  reelSpeed: 9,           // m/s the rope winches in while you hold on
  ringReelSpeed: 24,      // m/s: rings winch you in fast, so you whip round them
  ropeMin: 4,             // m: shortest the rope reels to
  swingAccel: 16,         // m/s² your facing adds along the swing
  swingMaxSpeed: 30,      // m/s
  ropeJumpBoost: 7,       // m/s upward when you jump off the rope
  scribblerPeriod: 1.3,   // s between shots: often enough that you wait for the next one and time it
  scribblerRange: 30,     // m
  mirrorFirst: 0.3,       // s a mirror waits after it first sees you, so you never stand about waiting
  mirrorBurst: 3,         // shots in a mirror's burst: miss the first, deflect the next
  mirrorGap: 0.3,         // s between the shots of a burst
  mirrorRest: 1.0,        // s from a burst's last shot to the next burst's first
  projectileSpeed: 20,    // m/s: fast, so a deflect is a reaction, not a stroll
  deflectWindow: 0.22,    // s a right-click deflect stays open
  deflectMissCooldown: 1.4, // s locked out after a deflect that catches nothing: miss it and you wait
  deflectHitCooldown: 0.15, // s after a deflect that catches a shot, before the next
  deflectRadius: 2.4,     // m: shots this close during the window are caught
  deflectConeDeg: 35,     // facing within this of the shooter sends the shot back at it
  deflectSpeed: 42,       // m/s of a returned shot (it homes on its shooter)
  gravity: 36,
  jumpVel: 12.5,
  airJumpVel: 13.5,
  groundAccel: 130,
  airAccel: 60,
  friction: 8,            // how fast speed above a run bleeds off on the ground
  rampSlow: 0.7,          // running up a ramp (not dashing), your speed bleeds down to this much of a run
  rampDrag: 30,           // m/s per s it bleeds at
  bodyHalf: { x: 0.3, y: 0.9, z: 0.3 },
  step: 1 / 120,
  maxFrame: 1 / 20,
};
