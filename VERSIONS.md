# INKLINE versions

Every version is a git tag. To look at or play an old one:

```
git checkout v1.2
```

and `git checkout main` to come back to the latest.

| Tag | What changed |
|---|---|
| v0.1 | First playable: third-person stickman, dash-strike, ink strokes, three levels, sketchbook look |
| v0.2 | Faster tuning, levels stretched to match, smoother rendering |
| v0.3 | First person, rubber-hose cartoon look |
| v0.4 | Settings menu (sensitivity, aim assist and more), first original score |
| v0.5 | Fast score, ink-wash restyle, ink trail and splats, shield pierce and Dash Line kills |
| v0.6 | Modern ink look, ink hands and enemies, darker punchier score |
| v0.7 | Blade hands, randomised slash effects and layered sound effects |
| v0.8 | Running animation for the blades |
| v0.9 | Punchier sound with music ducking, impact shake, 3-minute score, clearer visuals |
| v1.0 | Momentum-carrying strikes, mantle, bonus targets, new kill sounds |
| v1.1 | Plays without mouse capture when the page refuses it |
| v1.2 | Ghost of your best run, style rank meter with speed and combo |
| v1.3 | Rank colours, pulsing red at SSS |
| v1.4 | Animated ghost runner |
| v1.5 | Gold flashes for bonus kills, yours and the ghost's |
| v1.6 | Ten new stages, tutorials, online leaderboard, mouse stays captured |
| v1.7 | Mutes when the game is not focused |
| v1.8 | Two more stages: Smudge and Deadline |
| v2.0 | Cyberpunk city backdrop, motion blur and animated speed lines, chained dashes that keep and build speed |
| v2.1 | Pauses when the cursor leaves a window that cannot capture the mouse |
| v2.2 | Cracked-concrete scribble floors that shatter into tumbling chunks, dust and a shockwave when you slam through |
| v2.3 | Chained dashes no longer stack their length; the extra speed tapers off during the dash and fades after it |
| v2.4 | Leaderboard runs carry their ghost: a Race button on each board row plays that stage against the player's ghost |
| v2.5 | Ink charges shown as a three-part ring around the crosshair; the INK panel is gone |
| v2.6 | Online leaderboard switched on (Supabase); setup script grants the public key read and post access |
| v2.7 | Fix: the rank letter and combo number jumped to mid-screen in Chrome with some extensions (their CSS restyles any ".pop" class); the HUD now uses its own class name |
| v2.8 | Deflect on right-click (face the shooter to send its shot back); faster enemy shots; mirror turret that only deflect can kill; Slam is on C |
| v3.0 | Swinging grappling hook (free, walls and rings), rebindable keys, six tracks and a jukebox, and twelve rebuilt stages that turn, climb, circle towers and have shortcuts through cracked walls you Dash through |
| v3.1 | Mirror model, ink-glob shots, outlined shields, clear starts, matching gates, respawn fix, per-track instruments, accent colour wheel, the Carapace (stomp only), three new tutorials (grapple, stomp, deflect) and three grapple stages |
| v3.2 | Customisation screen: seven weapons (Ink Blade, Claws, Mini Scythe, Karambit, Light Blade, Kunai, Bare Fists), chosen per hand with a live preview, and the colour wheel moved there; strike reach 17 m at every aim-assist level; strikes never fling you back round; fix: stomping a Carapace froze the game |
| v3.3 | Breaking a shield with Ink costs the Ink (no refund); faster, more frequent shots; a deflect that misses locks you out for 1.4 s, one that catches is ready again at once |
| v3.4 | Game-mode tabs on the menu (Stages, Puzzle, Survival, Inkstorm); every weapon swings its own way (claws rake, scythe reaps, fists punch...) at its own speed, with its own sound |
| v3.5 | Watch any ghost in first person: Watch on each leaderboard row and on the results card; pause, restart, 1/4x to 2x |
| v3.6 | Puzzle mode: six puzzles with move limits (no jumping, two Dashes, three strikes...), an intro card before each, a moves-left strip; bests saved locally |
| v3.7 | Survival mode: The Inkwell arena with lifts and sliding platforms; an unkillable swarm (mites chase, spitters shoot); bounce on heads, Slam to launch; Dashes recharge, the hook lets go after 1.5 s and recharges for 3 s; longest run saved locally |
| v3.8 | Inkstorm (in development): horde mode on The Blotted Field. Melee swing arc, Dash on a cooldown, kills charge piercing ink shots, hearts, XP levels with a pick of three upgrades, Brutes that drop chests |
| v3.9 | 23 new looping tracks (30 to 60 s) in six moods: calm and happy for puzzles, dark for survival (turning heavy after 90 s), upbeat for Inkstorm, and three boss themes that play while a Brute is alive. The jukebox groups them by mood |
| v4.0 | Look in Customisation: Theme 1 (the original, the default) or Theme 2: inked silhouettes from the depth buffer, soft shade in corners, warm-near and cool-far air, a horizon-to-zenith sky, glowing accents, a printed-page grade and paper grain. Next: Inkstorm bosses, more weapons and power-ups, chests and loot boxes; Splitter, Charger and Phaser enemies |
| v4.1 | Mode tabs show only their own list: Stages, Puzzle, Survival and Inkstorm no longer all appear at once |
| v4.2 | Clicking a stage opens its card: Play (no ghost), Race my best, and the stage's leaderboard with Race and Watch on every run. Race and Watch sit side by side on the Leaderboards screen too |
| v4.3 | Oxanium font. Style meter: the rank letter slams in with a red slash and a shake, jitters with a colour split from S up, and drops away on a rank down. Enemy counter is a dial with one segment per enemy that pulses EXIT when they're all down |
| v4.4 | Weapons: every attack alternates hands (no more both-at-once), blades and hooks face in toward the middle, ink hands grip each weapon, and swings ease in from where the hand is and turn with the cut instead of flipping |
| v4.5 | Survival rebuilt: endless ramping waves you can cut down, strike/deflect/slam cooldowns, chargers, splitters and hunters, an event every minute, anti-camping, and a floor that cracks away at random. Cadence, a three-lane rhythm run on every song (in development). Mace and baseball bat. Per-hand weapon colours. Customisation in tabs with theme previews. Replays show the hook and the bonus-adjusted clock. Nine new puzzles; the first six move to Practice. Only a Slam bounces off enemies, with a cooldown |
| v4.6 | Replays: a quick hook in an older replay is drawn where it caught (on the floor, or the ring) instead of floating ahead of the runner. Dash is 30% weaker in Survival and Inkstorm |
| v4.7 | Themes: Night (the world turned over, pale ink on dark stone), GRASSLINE (in development: a forest, leaves for ink, leaf-crowned enemies, a rounder font, grass and twig sounds, birdsong, every track on acoustic-sounding instruments, and the game renamed), and Concrete Jungle (in development: a denser grey city, smog and hazard yellow). Each repaints every mode, Cadence included. Footsteps on grass and concrete |
| v4.8 | Themes: every preview is taken from the same spot in the same stage, so they match what you see. Enemies are easier to see: pale mint in GRASSLINE, brighter with a cyan edge in Night, true black in Concrete Jungle (hands keep the theme ink). GRASSLINE moves to the end under its own "Outdoors" heading, on a grassy button |
| v4.9 | Cadence: waits on a "How to play" card until you move or press a key, then the song starts from the top. A ground slam (C or right-click) takes slam rings with no jump; high orbs are jump then strike; walls are dash through or jump over; long notes are still hook and hold. Every hit lands with a kick and bass, a slam with a heavy boom |
| v4.10 | Cadence: three fixed lanes (one tap hops one lane, and a note counts the moment you are in its lane); a red hit line with a pad per lane that lights up when its note is ready; presses judged at the moment you made them, with slightly wider timing; long notes are strike and hold the button (no hook) |
| v4.11 | Cadence: a long note counts however long you keep holding past its end, and letting go just before the end counts too; the camera sits higher and looks down the road so notes coming are easy to read |
| v4.12 | Puzzles: no enemy count, just the pulsing EXIT sign from the start; no ghost, no Watch replay button and no leaderboard |
| v4.13 | Every staircase is now a smooth ramp. Running up a ramp bleeds your speed down to 70% of a run; a Dash (or a dash-strike) carries straight up at full speed. Running down a ramp keeps you on it. Replays now save which way you looked up and down as well as round, so they show where the runner was really looking (older replays still guess the pitch from movement) |
| v4.14 | Survival mobs move faster: mites start at 6.8 m/s (was 4.6) and top out at 12.5 (was 9); chargers and spitters walk at 5 (was 3.4 and 3.5) |
| v4.15 | Fix: on Switchback you could jump at a course edge wall, mantle onto its thin top and Dash straight over it. Mantling now only grabs real ledges (at least 0.9 m deep), so the 0.6 m edge walls of every stage can no longer be climbed; the 1 m climbing walls and steps still can. Switchback starts a fresh leaderboard (old runs are kept in the table, no longer shown) |
| v4.16 | Fix: jump + Up Stroke could still carry you onto and over a course edge wall (on P5 Switchback and every stage). Each thin edge wall now has an invisible barrier above it that blocks your body only (aim, hooks, shots and the drawing ignore it). Puzzles now have online leaderboards like stages: a card with the top 10, posting your new bests, and a Puzzles section in Leaderboards. Real puzzles post times only; Practice levels also post replays and get Race, Watch and Race my best like a stage |
| v4.17 | Fix: restarting mid-Dash kept the speed view (the wide field of view, rush and speed lines) running into the new run, so it felt like you carried the Dash. A restart now starts from rest at once |
| v4.18 | Fix: puzzle bests set before puzzles had leaderboards could never be posted (only a new best posts). When your saved best is not on a board, or beats your posted time, the stage or puzzle card and the results card now offer Post my best |
| v4.19 | New: One Line, a pure race at the top of Stages under its own Race heading (above Tutorial), with its own leaderboard. No enemies and no refills: 3 Ink, the gate open from the start, about 290 m of ramps, a cracked wall, a ledge, rings, a U-turn you can Dash across and a wide gap. The route bot takes 23 s without tricks |
| v4.20 | Cadence rebuilt: each song lays its own winding road and you run it on your own, steering. Notes wait along it with rings that close in on the beat: slash the red ones, deflect the blue ones; the closer the ring to the edge, the better (Perfect, Great, Good, Bad, Miss). Two buttons only, slashes never dash you. Older replays now guess where the runner looked (at strike targets, hooks, along jumps) |
| v4.21 | Daily login rewards (coins, stars, a loot box on day 7) and a wallet in the menu's top right with an Inventory (work in progress: loot boxes cannot be opened yet). Puzzle and Survival show your moves as bars on the centre left. Cadence: fewer notes (a beat apart, two in calm parts) and notes sit ahead of you on their beat, hit from up to 15 m |
| v4.22 | Cadence: slash enemies are red all over, deflect orbs blue, and every closing ring is gold. Background towers that would stand on a course are left out, so long roads pass between them. The wallet (stars, coins, Inventory) sits inside the menu card under the version, all one height |
| v4.23 | The wallet (stars, coins, Daily reward, Inventory) moved to a row above the title, beside the version, so it never overlaps the title |
| v4.24 | One Line remade as the plainest course: a straight, one gentle ramp, a block in the sky to hook, and the gate. 3 Ink, no enemies; a fresh leaderboard for the new layout |
| v4.25 | First-person arms hang from the shoulders: the elbow bends to reach the grip, so a swing never pulls the arm off the body. Hands close to each weapon's own grip and nothing passes through the fingers; cuts ease in, follow through and settle, inspects turn smoothly and open the hand for twirls |
| v4.26 | Daily rewards always stick: closing the reward card collects it too, so it never asks again the same day |
| v4.27 | Survival is harder: the first tile cracks at 8 s (was 20), then one every 5 s down to every 1.2 s (was 9 s down to 2.5 s), with less warning; every enemy moves and chases faster, and waves spawn quicker |
| v4.28 | Cadence: an Assist switch on the start card walks the road and hits every note for you (scores marked ASSIST); the health bar drains faster with each miss in a row and refills with every hit; songs grouped Easy / Normal / Hard / Expert by tempo. Leaderboards for Survival and Inkstorm (longest run) and every Cadence song (highest score), with no replays |
| v4.29 | GRASSLINE is out of development, and its music (twice as loud) and sound effects now match the other themes. Cadence: the Assist only moves and turns you, the hitting is yours; the score sits bottom right, clear of the style meter; accuracy no longer reads 100% after only misses |
| v4.30 | Cadence: the song plays up front (louder, over the hits) while you are in Cadence; at the end of the road you ease to a stop short of the gate instead of running into it; GRASSLINE trees are left out wherever they would stand on a course, like the city towers |
| v4.31 | Songs sound more different: eight lead voices (saw, pluck, acid, FM bell, synth brass, 8-bit chip, organ, gliding lead) spread so no two songs side by side share one; GRASSLINE keeps each song's own pad, arpeggio and percussion and has five forest voices (woodwind, kalimba, nylon guitar, ocarina, harp) |
| v4.32 | Cadence: weapon swings and hit sounds play at about half their usual level so the song comes through |
| v4.33 | Survival: you run at about 10 m/s (was 14) and mites aim where you are heading, so running laps round the edge no longer outruns them. Cadence: timing is more forgiving (Perfect within 70 ms, Great 130, Good 200, Bad 280; was 50/100/160/240) and grade cut-offs a little lower |
| v4.34 | Customisation (weapons, colours, theme) can be opened from the pause menu too; Done or Esc goes back to the pause menu |
| v4.35 | Puzzles get replays like stages: a puzzle run posts its replay, so you can race your own best, race or watch anyone else's from the puzzle's leaderboard, and watch your run from the results |
| v4.36 | Old runs get their replays: on your first click each visit, any posted run of yours that went up without a replay is posted again with the replay your browser saved for that exact time (the board shows the copy with the replay), so old puzzle runs can be raced and watched too |
| v4.37 | Cadence hold notes: some notes (slash or deflect) have a line running on along the road to a gold ring; hit the note, then keep the button down until the line runs out. Holding to the end scores a second Perfect and adds to the combo; letting go early is a miss. Holds last at least 0.75 s and nothing else comes during one |
| v4.38 | Item looks and sounds, ready for the coming crates and shop (not obtainable yet): weapon finishes with their own hand tints, kill ink and swing streak; kill bursts; trails that also theme your speed lines; gate styles and board titles. Calmer hatched speed lines. Every sound effect is stronger and sits in a short room, with debris after kills. A Fullscreen button on the menu and pause screens. Plan pages for crates and currency, and an items preview, in docs/ |
| v4.39 | Smaller daily rewards: 20, 30, 40, 50 coins, a star, 60 coins, then a star and a loot box on day 7 (200 coins and 2 stars a week, down from 450 and 6). Buy an Ink Box for 1,000 coins in the Inventory |
| v4.40 | Open loot boxes: a reveal in the game's paper and ink, with the odds and bad-luck floors (an Epic within 15 boxes, a Legendary within 60) shown in the Inventory; duplicates turn into coins. A Collection tab lists every item: click what you own to wear it. Only items you own can be worn |
| v4.41 | Coins from play: a stage run pays half its gold time (full 3 times a course a day, half the next 3), +15 for a new best, Cadence 10 to 60 by grade, Survival and Inkstorm by time; all capped at 250 a day. One-time rewards on a Welcome back card, paid for what you'd already done: a star per Ace and per Cadence S rank, coins for first clears, medals and puzzles, and 3 Gilded Boxes for everyone who played before boxes arrived. Each is recorded per board name, so none pays twice on any device |
| v4.42 | Medal coins no longer stack: a stage's best medal is worth 20 / 30 / 50 / 80 in all, and moving up a medal pays only the difference (an Ace stage is 120 with its first clear, not 220). The rewards card shows one line per stage |
| v4.43 | Boxes open as a 3D crate (Ink, and black-and-gold Gilded): three shakes, the seal cracks, the lid flies off in a splash of ink, and the item card rises out and flips. Wearing something takes off what it covers: a Mythic takes off the finish, kill burst, speed trail, title and Mastery finishes; any of those takes the Mythic off |
| v4.44 | Finish gate styles play on the results card too: Finish Ribbon stretches across your time and snaps, its ends swinging off the card; Printing Press stamps your time onto the card with a jolt |
| v4.45 | Printing Press stamps the big time itself on the results card, in red ink, instead of a small stamp in the corner |
| v4.46 | Replaying a course pays a little less each time: each run of the same course in a day pays 80% of the one before (20, 16, 12, 10…), about 5 times the first run in all; other courses in between don't reset it, a new day does |
| v4.47 | A shop: an Ink Shop tab (and a Shop button on the menu) with the boxes on a shelf, prices, odds bars and a counter. Coins come faster: a run pays its gold time (85% each replay that day), bests +25, Cadence D20 to S100, Survival 1 per 2 s after 20 s, 600 a day. A stage's or puzzle's one-time rewards are paid on its results screen. A Finishers setting (Enter skips a Mythic finisher). Escape closes the Inventory |
| v4.48 | Mythic finishers are an event: cinematic bars, the set's name across the screen, screen shake, 2.8 s, and much bigger effects (five dragons, a bolt storm, a sky of constellations, a ring of fire, a vast black hole). The gate clears out of the way while one plays. Any key or click skips it |
| v4.49 | The game focuses on speedruns and challenges: only Stages and Puzzle show on the menu. Survival, Inkstorm and Cadence are hidden (not removed), and so are the Cadence hit sounds, which crates no longer drop |
| v4.50 | A daily shop: four items a day for coins (the first always Rare or Epic), one free reroll and one for 100 coins, each redrawing all four. The 1st place time on every board shows how many days it has held. 1st place can be raced but not watched; everyone below can be watched. Ghosts no longer draw their route. The Leaderboards screen leaves out the hidden modes |
| v4.51 | The Gilded Box is sold in the shop for 3 stars. Open all your Ink Boxes or all your Gilded Boxes at once: one crate glowing in the best tier inside, then every card flips, best last. World themes come from boxes: Night (Rare), Concrete Jungle (Epic), GRASSLINE (Legendary); everyone starts back on Theme 1. Concrete Jungle has its own sounds: grit, cracking concrete, steel and the city far off |
| v4.52 | Point at any item in a menu (Inventory, shop, box reveals, Customise weapons) for a card with a live preview of what it does. Ghosts now look as their runner wore them: race or watch someone's run and see their ghost skin and speed trail (runs posted from now on) |
| v4.53 | Your own Ink Dragon trail starts a little behind you, so it stays out of your view; on ghosts it still starts at the runner |
| v4.54 | Reworked finishers, with new names for some and their sounds retimed. A tester link (?tester) asks for the tester phrase and turns on tester mode in that browser; ?tester=off turns it off |
| v4.55 | Turning tester mode on or off fetches fresh copies of the game files first, so a browser holding older copies right after an update still gets tester mode |
| v4.56 | Hole Punch looks nothing like Petal Storm now: a hole punched through the air, a ring of paper circles that snaps out and stops, then drops like coins |
| v4.57 | Ten new puzzles (P10 to P19) built around the Slam, with two new enemies: watchers that fire at you in the air, and drummers whose rings sweep their floor |
| v4.58 | Stars unlock items from the Collection (any Epic for 10, any Legendary for 25); watchers show a red aim line as they lock on, and their bolt is a bright red spear |
| v4.59 | World themes stay box-only: stars no longer unlock Concrete Jungle or GRASSLINE from the Collection |
| v4.60 | Mirrors fire in quick bursts soon after they see you, so you no longer stand waiting; sending one shot back breaks the mirror and shatters the rest of its burst |
| v4.61 | The leaderboard no longer has a minimum time per stage, so new tech can post fast times; it only checks a time is above zero |
| v4.62 | Boxes sometimes tease: the glow shows a lower or higher tier and then turns, or stays dark until it bursts (the item is already decided). A gift of 5 Ink Boxes for everyone, today only |
| v4.63 | Replays and ghosts show what their runner wore (weapon finishes, kill bursts, trail, gate), never your own look |
| v4.64 | Stage peek: hover or keyboard-focus a stage or puzzle in the level select (long-press on touch) to see a small 3D model of it that opens on the overview and circles the whole stage, with its enemies, hook points and Ink |
| v4.65 | Tournament is a tab next to Stages and Puzzle; the game now checks for fresh files after every update, so the tester link and new versions work straight away |
| v4.66 | Replays open the exit when the run did (older replays: as the runner reaches it); the tournament vote numbers stages like the menu and includes practice puzzles and One Line |
| v4.67 | Tournament race countdown at the top left, live the whole race on every screen (red near the end, flashing in the last 10 s) |
| v4.68 | Tournament: watch your own runs before picking your style run, a "Time to see the races!" countdown before the replays, and everyone goes back to a fresh lobby together after the show |
| v4.69 | Puzzles: no ink ring around the crosshair; Ink is a row on the moves panel with the other resources |
| v4.70 | Tournament: pick the one run you submit (its time is your place); locking in never ends the race and you can keep playing; 30 s to pick once time is up, else your fastest; no replay for runs over a minute; the top three replays 3rd to 1st with the winner kept secret, then the winner and the full scoreboard |
| v4.71 | Masteries: a big effect and sound on every slash and kill, with first-person hover previews; Newsprint is now Epic and every Epic finish is animated |
| v4.72 | Masteries: one at a time; a Mastery and a weapon finish replace each other; equipping one puts its weapon in both hands, and changing weapon takes it off; every Mastery skin is animated |
