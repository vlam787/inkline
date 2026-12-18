# INKLINE — Game Design (v1 prototype)

*Working title. 2026-12-18.*

## Intent
A third-person stickman speedrun action game. The player wants **both** halves:
fast, replayable speedrunning (shave seconds, chase medals) **and** combat that
feels powerful and stylish. Inspiration is the *feel* of Neon White (killing as
routing, short levels, instant retries), not its content.

**Design rule:** killing an enemy must be the fastest way forward, never a
detour. The fastest route and the most stylish route are the same route.

## Goals
- Movement and combat that feel great before there's much content.
- Short levels (30–90 s) with a timer, medals and an instant retry.
- A distinct sketchbook / stickman look that reads clearly at speed.

## Non-goals (v1)
- Story, cutscenes, dialogue, characters.
- Music (sound effects only).
- Ghost replays, leaderboards, level editor, gamepad support, mobile.
- More than 3 levels.

## Anti-goals (failure even if it "works")
- Floaty or sluggish controls; input that feels dropped.
- Deaths that feel unfair (hit by something you couldn't see, or the camera's fault).
- Anything that copies Neon White's names, characters, art, card visuals or levels.

## Approaches considered
**Attack style:**
- **A. Melee dash-strike (chosen).** Lunge into a targeted enemy, keep your momentum, get a boost upward. It's stylish and suits third person, because aim-assist picks the target.
- B. Ranged ink shots: high aim-skill ceiling, but aiming from behind the character feels clumsy.
- C. Hybrid melee + ranged stroke: the most depth, but more to tune and teach. It can come back later if levels need it.

**Tech:** a Three.js browser game (my call). You play it from a link with no install, and it's fast to iterate on. The alternative was Godot, which is heavier to set up and share.

## Core loop
Spawn → kill enemies while moving → once all are dead the **goal gate** opens →
touch it → time and medal screen → **R** retries instantly (any time, including mid-run).

Medals per level: Bronze / Silver / Gold, plus a hidden **Ace** time that is
shown only after you earn Gold. Best time and medal are saved in localStorage.

## Player movement
| Action | Input | Notes |
|---|---|---|
| Move | WASD (relative to the camera) | Fast acceleration, high air control |
| Camera | Mouse (pointer lock) | |
| Jump | Space | Coyote time 0.1 s, jump buffer 0.12 s, a short tap gives a short hop |
| Dash-strike | Left click | See Combat |
| Restart | R | Instant, no fade longer than about 0.15 s |

Ground speed is about 10 m/s and can be pushed above that by strikes and strokes.
Momentum is preserved in the air.

## Combat: the dash-strike
- **Targeting:** the nearest enemy within 12 m inside a 35° cone around camera-forward that has line of sight. The target gets a red ink circle while it's in range.
- **With a target:** a 0.12 s lunge to the enemy. The kill is instant (every enemy dies in one hit in v1). Afterwards: hit-stop of about 60 ms, screen shake, ink-splat particles, your horizontal speed is kept (at least 12 m/s in the lunge direction) and you get a **6 m/s upward pop**. Chaining strikes is how you cross gaps.
- **Without a target:** a short forward slash with a 0.35 s cooldown. It doesn't move you much.
- A strike in the air also resets the air stroke (see Up Stroke).

## Ink and strokes
Each kill adds +1 Ink. There are at most 3 Ink, shown as three brush blobs on the HUD. Each level sets its starting Ink (usually 0–1).

| Stroke | Input | Cost | Effect |
|---|---|---|---|
| Dash Line | Shift | 1 | 0.18 s horizontal zip, 25 m/s, in the move direction (camera-forward if you're not moving); ignores gravity while it lasts |
| Up Stroke | Space in the air | 1 | A strong double jump (once per airtime; strikes reset it) |
| Scribble Slam | Ctrl or C in the air | 1 | Fast plunge. It breaks "scribble floors", kills enemies in a 3 m radius when you land, and bounces you up if you hold Space |
| Grapple Line | E | 1 | Pulls you to the highlighted anchor ring in view (within 25 m), then launches you past it |

## Enemies (all black line-art, with red ink for anything dangerous)
- **Blot:** stationary blob. It's pure route fuel.
- **Scribbler:** turret. It fires a slow red projectile at you every 2 s once you're within 30 m.
- **Shield Doodle:** blocks strikes from the front. Kill it from behind (more than 90° off its facing), from above (player at least 1 m higher), or with a Slam. It turns slowly to face you.
- **Floater:** hovers in the air. It's meant to be chained mid-jump.

Getting hit by anything kills you in one hit, and falling out of the level does too → instant restart.

## Levels (v1)
1. **First Line:** move, jump, Blots, dash-strike chains across gaps. Teaches "kill to cross".
2. **Ink Well:** Dash Line and Up Stroke, Scribblers, Floaters.
3. **Full Page:** Slam (scribble floors, Shield Doodles), Grapple, everything mixed together.

Levels are built from data (blocks, enemies, anchors, gate, medal times) so it's easy to add more.

## Look: the sketchbook
- The world is off-white notebook paper with faint blue ruled lines. Geometry is white with heavy black outlines.
- The stickman is a procedural rig: head circle, line limbs, a run cycle, a jump pose, and a slash smear.
- "Boiling lines": outlines jitter slightly about 12 times a second so everything looks hand-drawn.
- Colour is used only for meaning: **red** = danger / target, **blue** = Ink / strokes, **gold** = goal gate.
- Speed lines at the screen edge, and the field of view widens as speed rises.

## Camera (third person)
- Over the shoulder, with smooth follow. It pulls back and the field of view widens as speed rises.
- It's pushed forward when a wall is in the way (camera collision) so it never clips through.
- A drop shadow sits under the player at all times, which helps judge where you'll land.

## Feel checklist
Coyote time, jump buffer, variable jump height, hit-stop, screen shake, a field-of-view kick,
squash and stretch on the stickman, synthesized sound effects (WebAudio) for jump, strike,
kill, stroke, death and gate. Restart is under 0.2 s.

## HUD
The timer (mm:ss.ms), the Ink blobs, the enemy count, the strike target marker, and a medal
target line ("Gold: 0:24.50"). There's a level-select screen showing best times and medals.

## Delivery
A single web page (Three.js) published as a private link for you to play and share
when you want. Desktop browsers with keyboard and mouse.

## Left to the builder
- Exact physics numbers beyond the ones above (tune by feel).
- How the outlines are drawn (edge geometry or an outline shader) and how the wobble is done.
- How Three.js gets loaded (bundled inline vs. a CDN), based on what the publishing platform allows.
- Medal times: set after the levels are playable (Gold ≈ a clean dev run + 10%).
