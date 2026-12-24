// Level recipes. The path runs along +z; lanes are -1 left, 0 centre, 1 right (bitmask 1, 2, 4).
export type Kind = 'log' | 'iron' | 'gap' | 'pile' | 'rot' | 'tree' | 'bait' | 'hive' | 'spill' | 'lure' | 'branch' | 'drop' | 'swing' | 'barrel' | 'bear' | 'beaver' | 'seesaw' | 'rolltree'

export interface Ob {
  kind: Kind
  /** Where it starts along the path (m). */
  z: number
  /** Length along the path (gaps, rotten planks). */
  len: number
  /** Lanes it blocks: 1 left, 2 centre, 4 right. */
  lanes: number
  /** Falling tree: shakes before it falls. */
  warn: boolean
  /** Show the gesture the first time. */
  tutorial: boolean
  /** Swinging log: where in its swing it is at the start (rad). */
  phase: number
}

/** A coin to pick up: lane -1..1, height of its centre above the planks. */
export interface Coin { z: number; lane: number; y: number }

export interface Level {
  /** Key of the place name in i18n (place.N). */
  place: number
  speed: number
  finish: number
  obs: Ob[]
  coins: Coin[]
  /** What each coin picked up is worth: more the further into the forest, so the last shop items stay in reach. */
  value?: number
  /** A leg of the endless walkway; look: which level's place and time of day it wears. */
  endless?: boolean
  look?: number
}

/** Coin heights: picked up running (low) or only at the top of a jump (high). */
/** A coin's worth on level i (0-based): 1 for the first ten levels, then one more every ten. */
export const coinValue = (i: number) => 1 + Math.floor(i / 10)
export const COIN_LOW = 0.9
export const COIN_HIGH = 2.1

export const L = 1, C = 2, R = 4
export const LEVEL_COUNT = 100

const ob = (kind: Kind, z: number, extra: Partial<Ob> = {}): Ob => ({ kind, z, len: 1, lanes: 7, warn: false, tutorial: false, phase: 0, ...extra })
/** A low branch across the path: slide under it. */
const branch = (z: number, tutorial = false) => ob('branch', z, { tutorial })
/** A branch that hangs high enough to run under, until it drops as you come. */
const drop = (z: number) => ob('drop', z)
/** A log on two ropes swinging across the path. */
const swingLog = (z: number, phase: number) => ob('swing', z, { phase })
/** A bear charging down the walkway at you; it follows your lane until it is nearly on you, then commits. Dodge it: if its paw catches you, you live, but
 * your axe and helmet are smashed for the rest of the level (you carry on with an old axe). */
const bear = (z: number, lane: number) => ob('bear', z, { lanes: lane })
/** The charging bear: how fast it runs (m/s) and how many seconds of your run ahead it sets off. */
export const BEAR_V = 5.5, BEAR_LEAD = 2.8
/** Seconds before it reaches you that the bear stops following your lane and commits: the moment to dodge. */
export const BEAR_COMMIT = 0.42
/** A beaver gnawing the post beside an edge lane: the planks of that lane give way just before you get there. */
const beaver = (z: number, side: -1 | 1) => ob('beaver', z, { lanes: side < 0 ? 1 : 4, len: BEAVER_LEN })
/** A seesaw sticking into an edge lane with a log on its far end, outside the railing: step on it and the log comes down on you. */
const seesaw = (z: number, side: -1 | 1) => ob('seesaw', z, { lanes: side < 0 ? 1 : 4 })
/** A tree that falls across the path, then rolls at you. */
const rolltree = (z: number) => ob('rolltree', z)
/** A barrel standing in a lane; as you come near it starts rolling at you and bounces over into your lane. */
const barrel = (z: number, lane: number) => ob('barrel', z, { lanes: lane })

/** First level (1-based) where each newer trap can turn up; the first one of each comes on its own. */
/** The rolling barrel: how fast it rolls (m/s) and how many seconds of your run ahead it sets off. */
export const BARREL_V = 3.2
export const BARREL_LEAD = 2.2
export const FIRST: Partial<Record<Kind, number>> = { branch: 8, swing: 12, drop: 16, barrel: 50, bear: 55, beaver: 62, seesaw: 70, rolltree: 86 }
/** From this level some rotten planks are disguised as sound ones (only three little white mushrooms give them away). */
export const SHROOMS_FROM = 78
/** How long the beaver's hole is, and the seesaw's seconds between stepping on it and the log landing on you. */
export const BEAVER_LEN = 2.4
export const SEESAW_FLIGHT = 0.55
/** The rolling tree: seconds it takes to fall across the path before it starts rolling at you. */
export const ROLLTREE_FALL = 0.45
const log = (z: number, tutorial = false) => ob('log', z, { tutorial })
const iron = (z: number) => ob('iron', z)
const gap = (z: number, len = 2.6, tutorial = false) => ob('gap', z, { len, tutorial })
const pile = (z: number, lanes: number, tutorial = false) => ob('pile', z, { lanes, tutorial })
const rot = (z: number, lane: number) => ob('rot', z, { len: 2.4, lanes: lane })
const tree = (z: number, warn: boolean) => ob('tree', z, { warn })
const bait = (z: number, lane: number) => ob('bait', z, { lanes: lane })
const hive = (z: number) => ob('hive', z)
/** A pile that spills: a log rolls off it into the free lane as you come. */
const spill = (z: number, lanes: number) => ob('spill', z, { lanes })
/** A lone coin high up just before a gap: jump for it and you come down in the gap. */
const lure = (z: number) => ob('lure', z)

/** Deterministic 32-bit generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function handmade(): Level[] {
  const lv = (place: number, speed: number, finish: number, obs: Ob[]): Level => ({ place, speed, finish, obs, coins: [] })
  return [
    // 1: chop, jump, dodge one at a time, then the first troll: a tree drops onto you.
    lv(0, 5.2, 100, [log(22, true), gap(40, 2.6, true), pile(58, C | R, true), ob('tree', 80, { warn: true, tutorial: true })]),
    // 2: the same gestures a little faster, then a rotten plank that looks like the others.
    lv(1, 5.4, 132, [log(20), pile(34, L | C), gap(48), log(62), rot(76, C), gap(92), pile(106, C | R), log(118)]),
    // 3: the honey bait: chop it and the bees blind you off the walkway.
    lv(2, 5.6, 128, [log(20), gap(34), log(48), bait(64, C), pile(82, L | C), log(96), rot(108, R), log(118)]),
    // 4: an iron log throws the axe back: jump it. The tree falls again, this time it creaks first.
    lv(3, 5.8, 140, [log(20), log(34), iron(50), gap(66), tree(86, true), pile(104, C | R), iron(118), log(130)]),
    // 5: a hive across the whole path: chop only while the swarm is away.
    lv(4, 5.9, 136, [log(20), gap(34), bait(50, L), ob('hive', 70, { tutorial: true }), pile(88, L | C), iron(102), tree(116, true), log(128)]),
    // 6: the pile you dodge spills a log into your lane: jump it.
    lv(5, 6.0, 136, [log(20), gap(34), pile(48, L | C), log(62), spill(80, C | R), gap(98), log(112), lure(126), gap(128)]),
  ]
}

/** The coins of a level: a row over every obstacle; over the trolls they are the bait. */
export function coinsFor(level: Level): Coin[] {
  const out: Coin[] = []
  const row = (z: number, y: number, lanes = 7) => { for (let l = -1; l <= 1; l++) if (lanes & (1 << (l + 1))) out.push({ z, lane: l, y }) }
  const trail = (z0: number, z1: number, lane: number) => { for (let z = z0; z <= z1 + 0.01; z += 1.5) out.push({ z, lane, y: COIN_LOW }) }
  const laneOf = (mask: number) => (mask & 1 ? -1 : mask & 4 ? 1 : 0)
  for (const o of level.obs) {
    switch (o.kind) {
      case 'log': case 'iron': row(o.z, COIN_HIGH); break
      case 'gap': row(o.z + o.len / 2, COIN_HIGH - 0.3); break
      case 'pile': row(o.z, COIN_HIGH + 0.1, o.lanes); break
      case 'spill': trail(o.z - 6, o.z - 3, laneOf(7 & ~o.lanes)); row(o.z, COIN_HIGH, 7 & ~o.lanes); break
      case 'rot': trail(o.z, o.z + o.len, laneOf(o.lanes)); break
      case 'bait': trail(o.z - 4.5, o.z - 1.5, laneOf(o.lanes)); break
      case 'tree': trail(o.z - 9, o.z - 3, 0); break
      case 'hive': row(o.z + 1, COIN_LOW, 2); break
      // a trail in the bear's lane, up to about where it would meet you
      case 'bear': { const meet = o.z - BEAR_V * (level.speed * BEAR_LEAD) / (level.speed + BEAR_V); trail(meet - 3, meet, laneOf(o.lanes)); break }
      // where a greedy jump peaks, so it comes down in the gap that follows
      case 'branch': row(o.z, 0.55); break
      case 'drop': row(o.z, COIN_HIGH - 0.2, 2); break
      case 'swing': row(o.z - 4, COIN_LOW); break
      // up where a jump over the rolling barrel peaks, at about the spot it reaches you
      // the beaver's lane: coins along it, so the greedy keep to it
      case 'beaver': trail(o.z - 3, o.z + 1.5, laneOf(o.lanes)); break
      // the troll: a trail of coins on the boards that leads you right onto its end
      case 'seesaw': trail(o.z - 4.5, o.z, laneOf(o.lanes)); break
      case 'rolltree': row(o.z - BARREL_V * (level.speed * BARREL_LEAD) / (level.speed + BARREL_V) - 1, COIN_HIGH); break
      case 'barrel': row(o.z - BARREL_V * (level.speed * BARREL_LEAD) / (level.speed + BARREL_V) - 1.5, COIN_HIGH, 2); break
      case 'lure': out.push({ z: o.z + 3.2 - 0.32 * level.speed, lane: 0, y: COIN_HIGH }); break
    }
  }
  return out
}

/** Levels 7..100: the same obstacles, denser and a little faster each time (7 m/s up to 8.6 m/s: Petr found faster hard to watch). */
export function generate(i: number): Level {
  const t = Math.max(0, (i - 6) / (LEVEL_COUNT - 7))
  const level: Level = { place: 5 + (i % 15), speed: 6.0 + 1.1 * t, finish: 145 + 105 * t, obs: [], coins: [], value: coinValue(i) }
  fill(level, i, rng(1000 + i * 7919), 1.8 - 0.5 * t, t)
  return level
}

/** The endless walkway (after level 100), run as legs of ENDLESS_LEG metres, each in a new place: every trap, packed
 * tight, faster leg by leg (7 m/s up to 11 m/s by 3 km), coins worth a little more and trails of them between the traps.
 * Seeded, so a run is fixed once it starts. */
export const ENDLESS_LEG = 500
/** Seconds of running between two traps on the endless walkway (the levels go from 1.8 down to 1.3). */
export let ENDLESS_GAP = 1.35
export const setEndlessGap = (g: number) => { ENDLESS_GAP = g }
export function endless(seed: number, leg: number): Level {
  const i = LEVEL_COUNT - 1
  const speed = 7.0 + 4.0 * Math.min(1, (leg * ENDLESS_LEG) / 3000)
  const level: Level = { place: 5 + ((seed + leg) % 15), speed, finish: ENDLESS_LEG, obs: [], coins: [], value: 2, endless: true, look: (seed + leg * 37) % LEVEL_COUNT }
  const r = rng(seed * 31 + leg * 7919)
  fill(level, i, r, ENDLESS_GAP, 1)
  level.coins = coinsFor(level)
  // more coins: a trail down a random lane in every stretch between two traps
  const obs = [...level.obs].sort((a, b) => a.z - b.z)
  for (let k = 0; k + 1 < obs.length; k++) {
    const a = obs[k]!.z + (obs[k]!.len ?? 1) + 3, b = obs[k + 1]!.z - 4
    const lane = Math.floor(r() * 3) - 1
    if (b - a >= 3) for (let z = a; z <= b; z += 1.5) level.coins.push({ z, lane, y: COIN_LOW })
  }
  level.coins.sort((x, y) => x.z - y.z)
  return level
}

function fill(level: Level, i: number, r: () => number, gapSec: number, t: number): void {
  let z = 20
  let last: Kind = 'log'
  let treeDone = false, hiveDone = false, onceFrom = 0, lastZ = -99
  for (;;) {
    // a long leg lets the big one-offs (the falling tree, the hive) come round again every 250 m
    if (z - onceFrom > 250) { treeDone = hiveDone = false; onceFrom = z }
    const p = r()
    let k: Kind = p < 0.24 ? 'log' : p < 0.39 ? 'pile' : p < 0.55 ? 'gap' : p < 0.64 ? 'rot' : p < 0.72 ? 'bait' : p < 0.8 ? 'iron' : p < 0.88 ? 'spill' : p < 0.95 ? 'tree' : 'hive'
    if (k === 'tree' && treeDone) k = 'log'
    if (k === 'hive' && (hiveDone || i < 8)) k = 'pile'
    if (k === last && (k === 'gap' || k === 'rot')) k = 'log'
    if (k === 'iron' && (last === 'pile' || last === 'hive' || last === 'tree' || last === 'spill')) k = 'log'
    if (k === 'spill' && (last === 'gap' || last === 'rot')) k = 'pile'
    // the newer traps: one more draw, once their level has come; the first of each is shown on its own
    const q = r()
    const open = (Object.entries(FIRST) as [Kind, number][]).filter(([, from]) => i + 1 >= from).map(([nk]) => nk)
    const firstHere = open.find((nk) => i + 1 === FIRST[nk] && !level.obs.some((o) => o.kind === nk))
    if (firstHere && level.obs.length === 2) k = firstHere
    else if (q < Math.min(0.45, 0.08 * open.length) && k !== 'tree' && k !== 'hive') k = open[Math.floor((q / Math.min(0.45, 0.08 * open.length)) * open.length)]!
    if (k === last && (k === 'swing' || k === 'drop')) k = 'branch'
    const need = k === 'tree' ? 26 : k === 'hive' ? 22 : k === 'spill' ? 16 : k === 'swing' || k === 'barrel' || k === 'rolltree' || k === 'bear' ? 18 : k === 'beaver' || k === 'seesaw' ? 14 : 12
    // packed tight (endless), two traps that each close lanes come at least 15 m apart, so you are never made to cut
    // across the first one to reach the lane the second leaves open
    const lanesKind = (x: Kind) => x === 'rot' || x === 'pile' || x === 'bait' || x === 'spill' || x === 'beaver' || x === 'seesaw' || x === 'barrel' || x === 'bear'
    if (level.endless && lanesKind(k) && lanesKind(last) && z - lastZ < 15) k = 'log'
    // near the finish there is no room for a big trap: a log or a pile still fits, so the last stretch is not empty
    if (z + need > level.finish - 8) {
      if (z + 12 > level.finish - 2) break
      k = r() < 0.5 ? 'log' : 'pile'
    }
    const lane = 1 << Math.floor(r() * 3)
    const free = 1 << Math.floor(r() * 3)
    switch (k) {
      case 'log': level.obs.push(log(z)); break
      case 'iron': level.obs.push(iron(z)); break
      case 'gap': {
        const g = gap(z + 3, 2.4 + r() * 0.6)
        if (t > 0.1 && r() < 0.3) level.obs.push(lure(z + 1))
        level.obs.push(g)
        z += 3
        break
      }
      case 'pile': level.obs.push(pile(z, 7 & ~free)); break
      case 'rot': { const p = rot(z, lane); if (i + 1 >= SHROOMS_FROM && (i + 1 === SHROOMS_FROM || r() < 0.6)) p.phase = 1; level.obs.push(p); break }
      case 'bait': level.obs.push(bait(z, lane)); break
      case 'tree': r(); level.obs.push(tree(z + 6, true)); treeDone = true; z += 12; break
      case 'hive': level.obs.push(hive(z + 2)); hiveDone = true; z += 10; break
      case 'spill': level.obs.push(spill(z + 4, 7 & ~free)); z += 6; break
      case 'branch': level.obs.push(branch(z, i + 1 === FIRST.branch && !level.obs.some((o) => o.kind === 'branch'))); break
      case 'drop': level.obs.push(drop(z)); break
      case 'swing': level.obs.push(swingLog(z + 2, r() * Math.PI * 2)); z += 4; break
      case 'barrel': level.obs.push(barrel(z + 8, lane)); z += 8; break
      case 'bear': level.obs.push(bear(z + 10, lane)); z += 10; break
      case 'beaver': level.obs.push(beaver(z + 2, r() < 0.5 ? -1 : 1)); z += 2; break
      case 'seesaw': level.obs.push(seesaw(z, r() < 0.5 ? -1 : 1)); break
      case 'rolltree': level.obs.push(rolltree(z + 10)); z += 10; break
    }
    last = k
    lastZ = z
    z += level.speed * gapSec + r() * 4
  }
}

let cache: Level[] | null = null
export function levels(): Level[] {
  if (!cache) {
    cache = handmade()
    for (let i = cache.length; i < LEVEL_COUNT; i++) cache.push(generate(i))
    for (const l of cache) l.coins = coinsFor(l)
  }
  return cache
}
