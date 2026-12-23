// Cosmetic items: looks, sounds and names only. Nothing here touches the sim, so no item makes anyone faster.
// Each item belongs to one slot; the loadout holds at most one item per slot (or none: the game's usual look).
// The catalogue is the same list the crate plan shows. Mastery finishes belong to one weapon each and are earned,
// never found in crates or sold.

export const TIERS = ['common', 'rare', 'epic', 'legendary'];
export const SLOTS = {
  finish: { name: 'Weapon finish', when: 'On your weapons, in your hands, in every mode.' },
  burst: { name: 'Kill burst', when: 'What an enemy bursts into when you kill it.' },
  trail: { name: 'Speed trail', when: 'Shows when you move fast.' },
  ghost: { name: 'Ghost skin', when: 'How your replay looks to anyone racing or watching it.' },
  title: { name: 'Board title', when: 'Beside your name on the leaderboards.' },
  sound: { name: 'Cadence hit sound', when: 'Plays on every hit in Cadence, in place of the usual one.' },
  gate: { name: 'Gate style', when: 'Changes the finish gate on every stage and puzzle.' },
  theme: { name: 'World theme', when: 'The whole world, the menus and the sounds. Wearing one reloads the page.' },
};

// slots hidden while their mode is hidden: not dropped by crates and not shown in the Inventory
export const HIDDEN_SLOTS = ['sound'];

export const ITEMS = [
  ['graphite', 'finish', 'common', 'Graphite', 'Matte pencil grey with soft edges; each swing leaves a faint smudge of graphite dust.'],
  ['newsprint', 'finish', 'epic', 'Newsprint', 'Halftone dots and narrow columns of tiny type wrap the weapon, and the type scrolls slowly along it.'],
  ['chalk', 'finish', 'common', 'Chalk', 'Dusty white; every swing leaves a puff of chalk in the air for half a second.'],
  ['woodcut', 'finish', 'rare', 'Woodcut', 'Carved grooves and wood grain like a printing block; a hit stamps the pattern onto the enemy just before it bursts.'],
  ['blueprint', 'finish', 'rare', 'Blueprint', 'Cyan with white measure lines and a part number on the grip; inspecting it draws dimension arrows round it.'],
  ['indigo', 'finish', 'rare', 'Indigo Wash', 'Watercolour that bleeds darker toward the edge, and runs a little at full speed.'],
  ['goldleaf', 'finish', 'epic', 'Gold Leaf', 'Hammered gold over black ink, worn away at the grip; kills flick off tiny flakes of gold.'],
  ['stained', 'finish', 'epic', 'Stained Glass', 'Panes of colour in lead lines; the sky shines through them, and the light slides across as you turn.'],
  ['living', 'finish', 'legendary', 'Living Ink', 'The weapon never dries: ink runs down it and drips as you run, and every swing flings a thin arc of ink that clings to walls for a few seconds.'],
  ['tornpaper', 'burst', 'common', 'Torn Paper', 'The enemy rips in two like a page and the halves see-saw down.'],
  ['inkdots', 'burst', 'common', 'Ink Dots', 'A clean ring of round drops flies out, in place of the splash.'],
  ['cranes', 'burst', 'rare', 'Paper Cranes', 'Three to five folded cranes flap off the way you were heading.'],
  ['punch', 'burst', 'rare', 'Hole Punch', 'Kills punch a hole clean through the air: a ring of paper circles in your accent colour snaps out and stops dead, then they drop like coins and clatter on the floor.'],
  ['petals', 'burst', 'epic', 'Petal Storm', 'Petals in your accent colour, swept along with your speed, so a fast chain leaves a river of them behind you.'],
  ['shatter', 'burst', 'epic', 'Shatter', 'The enemy cracks like a window and falls in shards that catch the light.'],
  ['stroke', 'burst', 'legendary', 'Final Stroke', 'One huge brush stroke slashes across the sky where the enemy was and fades over a second; a fast chain of kills overlaps into calligraphy.'],
  ['hatching', 'trail', 'common', 'Hatching', 'Pencil cross-hatching gathers at the edges of the screen as you speed up.'],
  ['wake', 'trail', 'rare', 'Brush Wake', 'Dry-brush streaks peel off behind you, thickest on a Dash.'],
  ['comet', 'trail', 'epic', 'Comet Ink', 'A tail of ink hangs in the air behind you for a second; a Dash splatters it.'],
  ['ribbon', 'trail', 'legendary', 'Star Ribbon', 'A ribbon of tiny stars traces your exact path and twinkles out a few seconds later.'],
  ['outline', 'ghost', 'common', 'Outline', 'Just a fine line figure where you are.'],
  ['cutout', 'ghost', 'rare', 'Paper Cutout', 'A flat paper you, slightly crooked, that flaps as it turns.'],
  ['origami', 'ghost', 'epic', 'Origami', 'A folded figure that refolds itself into a crane at every jump and back on landing.'],
  ['puppet', 'ghost', 'legendary', 'Shadow Puppet', 'A jointed black silhouette on sticks, lit from behind with a warm glow.'],
  ['t-corner', 'title', 'common', 'Corner Cutter', 'In plain ink beside your name.'],
  ['t-offbeat', 'title', 'common', 'Off-Beat', 'In plain ink beside your name.'],
  ['t-gate', 'title', 'rare', 'Gatecrasher', 'In blue beside your name.'],
  ['t-thief', 'title', 'epic', 'Ink Thief', 'In red, with a small drip under the last letter.'],
  ['t-last', 'title', 'legendary', 'The Last Line', 'In gold, with a slow shine that runs across it.'],
  ['woodblock', 'sound', 'common', 'Woodblock', 'A dry, bright tock on every hit.'],
  ['drumskin', 'sound', 'rare', 'Drumskin', 'A deep hand drum, with a slap for Perfect.'],
  ['chimes', 'sound', 'epic', 'Glass Chimes', 'Each hit rings a chime that climbs the scale as your combo grows.'],
  ['g-ribbon', 'gate', 'rare', 'Finish Ribbon', 'A ribbon across the gate that snaps as you run through; the ends flutter.'],
  ['g-press', 'gate', 'legendary', 'Printing Press', 'The gate stamps your time onto the page as you cross, and the stamp stays on your results card.'],
  // world themes (theme.js): box rewards only, never in the daily shop
  ['th-night', 'theme', 'rare', 'Night', 'The world turned over: pale ink on dark stone, lit windows and bright outlines.'],
  ['th-concrete', 'theme', 'epic', 'Concrete Jungle', 'A heavier city of raw grey concrete, smog, sodium lamps and hazard yellow, with its own sounds: grit underfoot, steel and the city humming far off.'],
  ['th-grassline', 'theme', 'legendary', 'GRASSLINE', 'A forest: grass and soil, leaves for ink, warm wood, its own font, and birdsong in the music.'],
].map(([id, slot, tier, name, look]) => ({ id, slot, tier, name, look, ...(slot === 'theme' ? { theme: id.slice(3) } : {}) }));
/** the items crates can drop and the Inventory shows (everything outside a hidden slot) */
export const SHOWN_ITEMS = ITEMS.filter(i => !HIDDEN_SLOTS.includes(i.slot));

/** mastery finishes: one per weapon, earned with it (Ace 12 stages holding it, plus its feat) */
export const MASTERY = [
  ['m-blade', 'blade', 'Inkwell Edge', 'The blade becomes a sheet of flowing ink in your accent colour; every slash flings a wet brush stroke across the air that drips as it fades, and a kill splashes a circle of ink round the enemy.', '1,500 kills with it'],
  ['m-claws', 'claws', 'Raptor Script', 'Every slash rakes three glowing claw gashes through the air in your accent colour; a kill crosses five of them through the enemy.', '150 times: three kills within one second'],
  ['m-scythe', 'scythe', 'Crescent', 'The crescent glows softly pale; every slash leaves a moon-white crescent hanging in the air with silver motes, and a kill raises a full moon behind the enemy.', '600 kills while in the air'],
  ['m-karambit', 'karambit', 'Coil', 'The finger ring spins when idle; every slash coils an ink spiral off the hook, and a kill winds it into the enemy until it snaps.', '300 kills straight off a hook'],
  ['m-lightblade', 'lightblade', 'Prism', 'The blade splits light into a rainbow edge; every slash fans out rainbow beams, and a kill bursts into rainbow rays and sparkles.', 'Reach top style rank 60 times'],
  ['m-kunai', 'kunai', 'Paper Plane', 'Every slash launches folded paper darts off the edge, and a kill sends a flock of paper planes swirling up.', '1,000 kills with it'],
  ['m-fists', 'fists', 'Iron Ink', 'The wraps turn into bands of ink-black iron; every punch sends out a shockwave ring, and a kill blasts an impact ring and flying iron shards.', '600 slam kills'],
  ['m-mace', 'mace', 'Bell', 'Every swing rings out golden rings of sound, and a kill swings a ghostly bell over the enemy that rings like the real thing.', '1,000 kills with it'],
  ['m-bat', 'bat', 'Home Run', 'Chalk-white tape and stitched seams; every swing knocks a chalk-white ball streaking off, and a kill is a home run that rockets away with a crack of light.', '300 deflect kills'],
].map(([id, weapon, name, look, feat]) => ({ id, slot: 'mastery', tier: 'mastery', weapon, name, look, feat }));

/** Mythic: five secret sets, never listed, priced or shown anywhere until someone owns one. Each one is a whole
 *  matching look (finish + kill burst + speed trail + an animated title) and wears over those slots while equipped.
 *  They only ever come as a hidden extra on top of a crate's normal drop (rollMythicBonus). */
export const MYTHIC = [
  ['x-dragon', 'Ink Dragon', 'Black lacquer with gold scales, and a shimmer of gold that ripples down the blade. Kills release a brush-drawn dragon that coils out of the enemy and climbs into the sky. At speed, gold embers and scales swirl in your wake.'],
  ['x-night', 'Starfall', 'The weapon is a window onto deep space: stars and nebula drift inside it as you turn. Kills crush the enemy into a point of light that bursts into a constellation, with lines drawn between the stars. Your path leaves stardust and nebula clouds.'],
  ['x-storm', 'Skysplitter', 'Slate-dark metal with lightning crawling through it. Kills call a bolt down from the sky onto the enemy, with a white flash and a scorch mark on the ground. At speed, sparks of lightning arc off you to the floor.'],
  ['x-ember', 'Ashfall', 'Paper that is always burning: a glowing edge eats along the blade and the paper renews behind it. Kills burn the enemy away like a page held to a flame, with ash rising. Embers and little flames trail behind you.'],
  ['x-void', 'Event Horizon', 'Darker than ink, with a bright ring of light swirling round it. Kills open a tiny black hole that drags the pieces in, collapses and throws out a shockwave. Your path drags dark wisps after you.'],
].map(([id, name, look]) => ({ id, slot: 'mythic', tier: 'mythic', name, look }));

/** the hidden chance, per crate opened, of a Mythic as an extra reward; never shown in the game */
export const MYTHIC_CHANCE = { gilded: 0.001, ink: 0.0001 };
/** roll the hidden Mythic extra for one crate: an id the player doesn't own yet, or null (also null once they own all five) */
export function rollMythicBonus(crate, rng = Math.random, owned = new Set()) {
  if (!(rng() < (MYTHIC_CHANCE[crate] || 0))) return null;
  const left = MYTHIC.filter(m => !owned.has(m.id));
  return left.length ? left[Math.floor(rng() * left.length)].id : null;
}

const BY_ID = new Map([...ITEMS, ...MASTERY, ...MYTHIC].map(i => [i.id, i]));
export const itemById = id => BY_ID.get(id) || null;
export const itemsIn = slot => ITEMS.filter(i => i.slot === slot);
export const masteryFor = weapon => MASTERY.find(m => m.weapon === weapon) || null;

const KEY = 'inkline.cosmetics';
const EMPTY = () => ({ finish: null, burst: null, trail: null, ghost: null, title: null, sound: null, gate: null, mythic: null, mastery: {} });

/** the equipped items, by slot (null = the usual look); anything unknown or in the wrong slot is dropped */
export function loadCosmetics(storage) {
  const L = EMPTY();
  let raw = null;
  try { raw = JSON.parse(storage?.getItem(KEY) || 'null'); } catch { raw = null; }
  if (!raw || typeof raw !== 'object') return L;
  for (const slot of Object.keys(SLOTS)) { const it = itemById(raw[slot]); if (it && it.slot === slot) L[slot] = it.id; }
  { const m = itemById(raw.mythic); if (m && m.slot === 'mythic') L.mythic = m.id; }
  for (const [w, id] of Object.entries(raw.mastery || {})) { const m = itemById(id); if (m && m.slot === 'mastery' && m.weapon === w) { L.mastery = { [w]: id }; L.finish = null; break; } }   // one Mastery, no finish with it (older saves could hold several)
  return L;
}
export function saveCosmetics(L, storage) { try { storage?.setItem(KEY, JSON.stringify(L)); } catch { /* blocked */ } }

/** the slots a Mythic set wears over */
export const MYTHIC_COVERS = ['finish', 'burst', 'trail', 'title'];
/** equip item id (or clear the slot with equip(L, slot, null)), taking off whatever it covers; returns a new loadout */
export function equip(L, idOrSlot, maybeNull) {
  const next = { ...L, mastery: { ...L.mastery } };
  if (maybeNull === null) { if (idOrSlot in SLOTS || idOrSlot === 'mythic') next[idOrSlot] = null; else delete next.mastery[idOrSlot]; return next; }
  const it = itemById(idOrSlot);
  if (!it) return next;
  // what the new item covers comes off, so nothing stays equipped but hidden: a Mythic covers the finish, kill burst,
  // speed trail, title and every Mastery finish; any of those (but a title, which only replaces the Mythic's title) covers the Mythic
  if (it.slot === 'mythic') { for (const k of MYTHIC_COVERS) next[k] = null; next.mastery = {}; }
  else if (it.slot === 'mastery' || (MYTHIC_COVERS.includes(it.slot) && it.slot !== 'title')) next.mythic = null;
  // a Mastery and a weapon finish take each other off, and only one Mastery is worn at a time
  if (it.slot === 'mastery') { next.mastery = { [it.weapon]: it.id }; next.finish = null; }
  else { if (it.slot === 'finish') next.mastery = {}; next[it.slot] = it.id; }
  return next;
}
/** the weapon of the Mastery worn, or null: wearing one puts that weapon in both hands */
export const masteryWeapon = L => Object.keys(L?.mastery || {})[0] || null;
/** the loadout with its Mastery taken off if a hand no longer holds that weapon (loadout {L, R} from weapons.js), else L itself */
export function fitMastery(L, loadout) {
  const w = masteryWeapon(L);
  return w && (loadout.L !== w || loadout.R !== w) ? { ...L, mastery: {} } : L;
}

/** the finish a hand holding weapon shows: a Mythic wears over everything, then the weapon's mastery look, then the loadout's finish */
export const finishFor = (L, weapon) => L.mythic || L.mastery?.[weapon] || L.finish || null;
/** what actually plays, with a Mythic wearing over its slots: { burst, trail, title } */
export const worn = L => ({ burst: L.mythic || L.burst, trail: L.mythic || L.trail, title: L.title || L.mythic || null });

/** what a loadout shows in a replay, saved into each ghost (ghost.js keeps the same fields) */
export const lookOf = L => ({ skin: L.ghost || null, trail: L.trail || null, burst: L.burst || null, finish: L.finish || null, gate: L.gate || null, mythic: L.mythic || null, mastery: { ...(L.mastery || {}) } });
/** the loadout a replay is shown in: its runner's look (null or an older replay: the usual look for what it never kept).
 *  Never mixed with the watcher's own loadout. Unknown or wrong-slot ids are dropped. */
export function lookLoadout(look) {
  const L = EMPTY(), l = look && typeof look === 'object' ? look : {};
  const put = (slot, id) => { const it = itemById(id); if (it && it.slot === slot) L[slot] = id; };
  put('ghost', l.skin); put('trail', l.trail); put('burst', l.burst); put('finish', l.finish); put('gate', l.gate); put('mythic', l.mythic);
  for (const [w, id] of Object.entries(l.mastery && typeof l.mastery === 'object' ? l.mastery : {})) { const m = itemById(id); if (m && m.slot === 'mastery' && m.weapon === w) L.mastery[w] = id; }
  return L;
}

// ---------- what a player owns ----------
const OWN = 'inkline.owned';
/** the ids a player owns (a Set); unknown ids are dropped */
export function loadOwned(storage) {
  let raw = null; try { raw = JSON.parse(storage?.getItem(OWN) || '[]'); } catch { raw = []; }
  return new Set((Array.isArray(raw) ? raw : []).filter(id => BY_ID.has(id)));
}
export function saveOwned(owned, storage) { try { storage?.setItem(OWN, JSON.stringify([...owned])); } catch { /* blocked */ } }
/** the loadout with anything this player may not wear (ok(id) false) taken off */
export function onlyWearable(L, ok) {
  const next = { ...L, mastery: {} };
  for (const k of [...Object.keys(SLOTS), 'mythic']) if (next[k] && !ok(next[k])) next[k] = null;
  for (const [w, id] of Object.entries(L.mastery || {})) if (ok(id)) next.mastery[w] = id;
  return next;
}
/** every id in the game, Mythics included: what a tester owns */
export const ALL_IDS = () => new Set(BY_ID.keys());

/** the Collection tab: every crate item and mastery weapon, owned or not, but a Mythic only once it's owned */
export function collection(owned) {
  const row = it => ({ ...it, owned: owned.has(it.id) });
  return [...ITEMS.map(row), ...MASTERY.map(row), ...MYTHIC.filter(m => owned.has(m.id)).map(row)];
}
