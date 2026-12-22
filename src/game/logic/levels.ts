// Level recipes. The path runs along +z; lanes are -1 left, 0 centre, 1 right (bitmask 1, 2, 4).
export type Kind = 'log' | 'iron' | 'gap' | 'pile' | 'rot' | 'tree' | 'bait' | 'hive'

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
  /** Slow down and show the gesture the first time. */
  tutorial: boolean
}

export interface Level {
  /** Key of the place name in i18n (place.N). */
  place: number
  speed: number
  finish: number
  obs: Ob[]
}

export const L = 1, C = 2, R = 4
export const LEVEL_COUNT = 100

const ob = (kind: Kind, z: number, extra: Partial<Ob> = {}): Ob => ({ kind, z, len: 1, lanes: 7, warn: false, tutorial: false, ...extra })
const log = (z: number, tutorial = false) => ob('log', z, { tutorial })
const iron = (z: number) => ob('iron', z)
const gap = (z: number, len = 2.6, tutorial = false) => ob('gap', z, { len, tutorial })
const pile = (z: number, lanes: number, tutorial = false) => ob('pile', z, { lanes, tutorial })
const rot = (z: number, lane: number) => ob('rot', z, { len: 2.4, lanes: lane })
const tree = (z: number, warn: boolean) => ob('tree', z, { warn })
const bait = (z: number, lane: number) => ob('bait', z, { lanes: lane })
const hive = (z: number) => ob('hive', z)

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
  return [
    // 1: chop, jump, dodge one at a time, then the first troll: a tree drops into your lane.
    { place: 0, speed: 7, finish: 100, obs: [log(22, true), gap(40, 2.6, true), pile(58, C | R, true), tree(80, false)] },
    // 2: the same gestures faster, then a rotten plank that looks like the others.
    { place: 1, speed: 8, finish: 132, obs: [log(20), pile(34, L | C), gap(48), log(62), rot(76, C), gap(92), pile(106, C | R), log(118)] },
    // 3: the honey bait: chop it and the bees blind you off the walkway.
    { place: 2, speed: 8, finish: 128, obs: [log(20), gap(34), log(48), bait(64, C), pile(82, L | C), log(96), rot(108, R), log(118)] },
    // 4: an iron log throws the axe back: jump it. The tree falls again, this time it creaks first.
    { place: 3, speed: 8.5, finish: 140, obs: [log(20), log(34), iron(50), gap(66), tree(86, true), pile(104, C | R), iron(118), log(130)] },
    // 5: a hive across the whole path: chop only while the swarm is away.
    { place: 4, speed: 8.5, finish: 136, obs: [log(20), gap(34), bait(50, L), hive(70), pile(88, L | C), iron(102), tree(116, true), log(128)] },
  ]
}

/** Levels 6..100: the same obstacles, denser and faster. */
export function generate(i: number): Level {
  const r = rng(1000 + i * 7919)
  const t = Math.max(0, (i - 5) / (LEVEL_COUNT - 6))
  const level: Level = { place: 5 + (i % 15), speed: 8.5 + 3.2 * t, finish: 130 + 120 * t, obs: [] }
  const gapSec = 1.95 - 0.6 * t
  let z = 20
  let last: Kind = 'log'
  let treeDone = false, hiveDone = false
  for (;;) {
    const p = r()
    let k: Kind = p < 0.26 ? 'log' : p < 0.44 ? 'pile' : p < 0.62 ? 'gap' : p < 0.72 ? 'rot' : p < 0.81 ? 'bait' : p < 0.9 ? 'iron' : p < 0.96 ? 'tree' : 'hive'
    if (k === 'tree' && treeDone) k = 'log'
    if (k === 'hive' && (hiveDone || i < 8)) k = 'pile'
    if (k === last && (k === 'gap' || k === 'rot')) k = 'log'
    if (k === 'iron' && (last === 'pile' || last === 'hive' || last === 'tree')) k = 'log'
    const need = k === 'tree' ? 26 : k === 'hive' ? 22 : 12
    if (z + need > level.finish - 8) break
    const lane = 1 << Math.floor(r() * 3)
    const free = 1 << Math.floor(r() * 3)
    switch (k) {
      case 'log': level.obs.push(log(z)); break
      case 'iron': level.obs.push(iron(z)); break
      case 'gap': level.obs.push(gap(z, 2.4 + r() * 0.6)); break
      case 'pile': level.obs.push(pile(z, 7 & ~free)); break
      case 'rot': level.obs.push(rot(z, lane)); break
      case 'bait': level.obs.push(bait(z, lane)); break
      case 'tree': level.obs.push(tree(z + 6, r() < 0.6)); treeDone = true; z += 12; break
      case 'hive': level.obs.push(hive(z + 2)); hiveDone = true; z += 10; break
    }
    last = k
    z += level.speed * gapSec + r() * 4
  }
  return level
}

let cache: Level[] | null = null
export function levels(): Level[] {
  if (!cache) {
    cache = handmade()
    for (let i = cache.length; i < LEVEL_COUNT; i++) cache.push(generate(i))
  }
  return cache
}
