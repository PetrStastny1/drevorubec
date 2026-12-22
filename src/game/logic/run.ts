// The run: pure, deterministic rules at a fixed 60 Hz step. No DOM, no clock, no randomness.
import type { Coin, Level, Ob } from './levels.ts'

export const DT = 1 / 60
export const LANE_W = 1.6
export const HALF = 2.6
const GRAVITY = 30
export const JUMP_V = 9.6
const REACH = 3
const CHOP_BUFFER = 0.22
export const HIVE_CYCLE = 2.6
/** Spill: how far ahead the log starts to roll, in seconds of running, and how long it rolls. */
export const SPILL_LEAD = 0.85
export const SPILL_ROLL = 0.35
/** Body centre above the feet, for picking up coins. */
const BODY = 0.9

/** Bought upgrades, 0..3 each: the axe reaches further, the helmet takes knocks, the boots jump and side-step better. */
export interface Gear { axe: number; helmet: number; boots: number }
export const NO_GEAR: Gear = { axe: 0, helmet: 0, boots: 0 }

export type Act = 'none' | 'chop' | 'jump' | 'left' | 'right'
export type Death = 'log' | 'iron' | 'gap' | 'pile' | 'rot' | 'tree' | 'bees' | 'hive' | 'spill'
export type Hint = 'chop' | 'jump' | 'dodge'

export interface ObState {
  ob: Ob
  done: boolean
  /** Run time when it was chopped, triggered or stepped on. */
  t0: number
  triggered: boolean
  landed: boolean
  /** Falling tree: base and tip of the trunk on the path. */
  baseX: number
  baseZ: number
  tipX: number
  tipZ: number
  /** Rotten plank gave way. */
  broke: boolean
}

export type RunEvent = 'chop' | 'jump' | 'land' | 'swing' | 'tree' | 'bees' | 'hive' | 'die' | 'win' | 'plank' | 'coin' | 'bonk' | 'spill'

export interface Run {
  level: Level
  gear: Gear
  /** Run time (s). */
  t: number
  px: number
  py: number
  pz: number
  vy: number
  lane: number
  veering: boolean
  blindUntil: number
  stopAtZ: number
  chopUntil: number
  /** When the axe last swung: one swing covers a chop that lands a moment later. */
  swungAt: number
  dead: Death | null
  won: boolean
  wood: number
  coins: number
  /** Which of the level's coins are taken. */
  taken: boolean[]
  /** Knocks the helmet can still take this run; no further harm until this time after one. */
  shield: number
  safeUntil: number
  /** A jump asked for during the jump hint, made at the gap's edge. */
  jumpArmed: boolean
  obs: ObState[]
  hint: Hint | null
  /** Rotten planks look different once one has given way under you. */
  seenRotten: boolean
  /** Events since the renderer last read them. */
  events: RunEvent[]
}

export const laneBit = (l: number) => 1 << (l + 1)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const nearestLane = (run: Run) => clamp(Math.round(run.px / LANE_W), -1, 1)
export const baitX = (ob: Ob) => (ob.lanes & 1 ? -1 : ob.lanes & 4 ? 1 : 0) * LANE_W

export function startRun(level: Level, seenRotten = false, gear: Gear = NO_GEAR): Run {
  return {
    level, gear, t: 0, px: 0, py: 0, pz: -6, vy: 0, lane: 0, veering: false, blindUntil: -1, stopAtZ: Infinity, chopUntil: -1, swungAt: -9,
    dead: null, won: false, wood: 0, coins: 0, taken: level.coins.map(() => false), shield: gear.helmet, safeUntil: -1, jumpArmed: false,
    hint: null, seenRotten, events: [],
    obs: level.obs.map((ob) => ({ ob, done: false, t0: 0, triggered: false, landed: false, baseX: 0, baseZ: 0, tipX: 0, tipZ: 0, broke: false })),
  }
}

/** Phase of the hive swarm, 0..1; it is home in the first half. */
export const hivePhase = (run: Run) => (run.t % HIVE_CYCLE) / HIVE_CYCLE
export const swarmHome = (run: Run) => hivePhase(run) < 0.5

const jumpV = (run: Run) => JUMP_V + 0.35 * run.gear.boots

function jump(run: Run): void {
  run.vy = jumpV(run)
  run.events.push('jump')
}

export function step(run: Run, act: Act): void {
  if (run.dead || run.won) return
  // during the chop hint a tap waits until the log is in reach
  if (act === 'chop') run.chopUntil = run.t + (run.hint === 'chop' ? 3 : CHOP_BUFFER)
  if (act === 'jump' && run.hint === 'jump') {
    run.hint = null
    run.jumpArmed = true
  } else if (act === 'jump' && run.py <= 0.001 && !run.veering) jump(run)
  if (run.jumpArmed && run.py <= 0.001) {
    const gap = run.obs.find((s) => s.ob.kind === 'gap' && s.ob.z - run.pz < 0.7 && s.ob.z - run.pz > -0.2)
    if (gap) { run.jumpArmed = false; jump(run) }
  }
  if ((act === 'left' || act === 'right') && !run.veering) {
    run.lane = clamp(run.lane + (act === 'left' ? -1 : 1), -1, 1)
    if (run.hint === 'dodge') run.hint = null
  }
  if (run.chopUntil > run.t && tryChop(run)) run.chopUntil = -1
  // every tap swings the axe, even at nothing (during the chop hint it swings when the log is in reach)
  else if (act === 'chop' && run.hint !== 'chop') swing(run)

  const dt = DT
  run.t += dt
  move(run, dt)
  if (!run.dead && !run.won) hazards(run)
  if (!run.dead && !run.won) pickCoins(run)
  if (!run.dead && !run.won) tutorial(run)
}

function pickCoins(run: Run): void {
  const cs: Coin[] = run.level.coins
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i]!
    if (run.taken[i] || Math.abs(c.z - run.pz) > 0.7) continue
    if (Math.abs(c.lane * LANE_W - run.px) < 0.85 && Math.abs(run.py + BODY - c.y) < 0.8) {
      run.taken[i] = true
      run.coins++
      run.events.push('coin')
    }
  }
}

/** A knock that kills, unless the helmet takes it. */
function hit(run: Run, why: Death): void {
  if (run.t < run.safeUntil) return
  if (run.shield > 0) {
    run.shield--
    run.safeUntil = run.t + 0.8
    run.events.push('bonk')
    return
  }
  die(run, why)
}

function move(run: Run, dt: number): void {
  const speed = run.pz >= run.stopAtZ - 0.01 ? 0 : run.level.speed
  run.pz = Math.min(run.pz + speed * dt, Math.max(run.stopAtZ, run.pz))
  const targetX = run.veering ? -4.8 : run.lane * LANE_W
  const maxDx = (run.veering ? 6 : 14 + 3 * run.gear.boots) * dt
  run.px += clamp(targetX - run.px, -maxDx, maxDx)
  const wasAir = run.py > 0.001
  run.vy -= GRAVITY * dt
  run.py += run.vy * dt
  if (run.py <= 0 && onGround(run) && !run.veering) {
    if (wasAir) run.events.push('land')
    run.py = 0
    run.vy = 0
  }
  if (run.veering && run.px < -3.6 && run.py < -0.6) return die(run, 'bees')
  if (run.py < -1.2) return die(run, run.veering ? 'bees' : run.obs.some((s) => s.broke) ? 'rot' : 'gap')
  if (run.pz >= run.level.finish) {
    run.won = true
    run.events.push('win')
  }
}

function onGround(run: Run): boolean {
  if (run.veering && run.px < -2.8) return false
  for (const s of run.obs) {
    const o = s.ob
    if (o.kind === 'gap' && run.pz > o.z + 0.25 && run.pz < o.z + o.len - 0.25) return false
    if (o.kind === 'rot' && (o.lanes & laneBit(nearestLane(run))) && run.pz > o.z + 0.3 && run.pz < o.z + o.len - 0.3) {
      if (!s.broke && run.py <= 0.02) {
        s.broke = true
        s.t0 = run.t
        run.seenRotten = true
        run.events.push('plank')
      }
      if (s.broke) return false
    }
  }
  return true
}

function tryChop(run: Run): boolean {
  let best: ObState | null = null
  let bestDz = 99
  for (const s of run.obs) {
    if (s.done) continue
    const o = s.ob
    const dz = o.z - run.pz
    let reachable = false
    const reach = REACH + 0.45 * run.gear.axe
    if (o.kind === 'log' || o.kind === 'iron' || o.kind === 'hive') reachable = dz > 0.2 && dz < reach
    if (o.kind === 'bait') reachable = dz > 0.2 && dz < reach + 0.5 && Math.abs(baitX(o) - run.px) < 2
    if (reachable && dz < bestDz) { best = s; bestDz = dz }
  }
  if (!best) return false
  swing(run)
  switch (best.ob.kind) {
    case 'log':
      best.done = true
      best.t0 = run.t
      run.wood++
      run.events.push('chop')
      if (run.hint === 'chop') run.hint = null
      break
    case 'iron':
      best.done = true
      best.t0 = run.t
      die(run, 'iron')
      break
    case 'bait':
      stung(run, best)
      break
    case 'hive':
      if (swarmHome(run)) die(run, 'hive')
      else {
        best.done = true
        best.t0 = run.t
        run.stopAtZ = Infinity
        run.events.push('hive')
      }
      break
  }
  return true
}

function swing(run: Run): void {
  if (run.t - run.swungAt < 0.3) return
  run.swungAt = run.t
  run.events.push('swing')
}

function stung(run: Run, s: ObState): void {
  s.done = true
  s.t0 = run.t
  run.blindUntil = run.t + 1.2
  run.veering = true
  run.events.push('bees')
}

export function segDist(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax, abz = bz - az
  const k = clamp(((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz), 0, 1)
  return Math.hypot(x - (ax + abx * k), z - (az + abz * k))
}

/** 0..1 of the falling tree's fall, after its warning shake. */
export const treeFall = (run: Run, s: ObState) => (s.triggered ? clamp((run.t - s.t0 - (s.ob.warn ? 0.6 : 0)) / 0.55, 0, 1) : 0)

function hazards(run: Run): void {
  for (const s of run.obs) {
    const o = s.ob
    switch (o.kind) {
      case 'log':
      case 'iron':
        if (!s.done && run.pz > o.z - 0.55 && run.pz < o.z + 0.5 && run.py < 0.62) {
          if (o.kind === 'iron') return die(run, 'iron')
          hit(run, 'log')
          if (run.dead) return
        }
        break
      case 'pile':
        if (run.pz > o.z - 0.75 && run.pz < o.z + 0.7 && run.py < 1.1)
          for (let l = -1; l <= 1; l++) if (o.lanes & laneBit(l) && Math.abs(run.px - l * LANE_W) < 1.05) { hit(run, 'pile'); if (run.dead) return }
        break
      case 'spill': {
        if (run.pz > o.z - 0.75 && run.pz < o.z + 0.7 && run.py < 1.1)
          for (let l = -1; l <= 1; l++) if (o.lanes & laneBit(l) && Math.abs(run.px - l * LANE_W) < 1.05) { hit(run, 'pile'); if (run.dead) return }
        if (!s.triggered && o.z - run.pz < run.level.speed * SPILL_LEAD) {
          s.triggered = true
          s.t0 = run.t
          run.events.push('spill')
        }
        // the rolled log lies across the free lane once it has rolled most of the way
        if (s.triggered && run.t - s.t0 > SPILL_ROLL * 0.6 && run.pz > o.z - 0.75 && run.pz < o.z + 0.75 && run.py < 0.62) {
          const free = 7 & ~o.lanes
          for (let l = -1; l <= 1; l++) if (free & laneBit(l) && Math.abs(run.px - l * LANE_W) < 1.05) { hit(run, 'spill'); if (run.dead) return }
        }
        break
      }
      case 'tree': {
        const trig = o.warn ? 11.5 : 8.4
        if (!s.triggered && o.z - run.pz < trig) {
          s.triggered = true
          s.t0 = run.t
          const target = nearestLane(run)
          const side = target < 0 ? -1 : 1
          s.baseX = side * 3.6
          // aim at where the player will be when it lands: it falls on them, not in front of them
          const hitZ = run.pz + run.level.speed * ((o.warn ? 0.6 : 0) + 0.55)
          s.baseZ = hitZ + 8.5
          s.tipX = target * LANE_W
          s.tipZ = hitZ - 0.6
          run.events.push('tree')
        }
        if (s.triggered && treeFall(run, s) >= 1) s.landed = true
        if (s.landed && !s.done && run.py < 1 && segDist(run.px, run.pz, s.baseX, s.baseZ, s.tipX, s.tipZ) < 0.75) {
          hit(run, 'tree')
          if (run.dead) return
          s.done = true
        }
        break
      }
      case 'bait':
        if (!s.done && Math.abs(run.pz - o.z) < 0.6 && Math.abs(run.px - baitX(o)) < 0.9) stung(run, s)
        break
      case 'hive':
        if (!s.done && o.z - run.pz < 1.6) run.stopAtZ = o.z - 1.6
        break
    }
  }
}

function tutorial(run: Run): void {
  // a hint that was not followed goes away once the obstacle is behind
  if (run.hint && !run.obs.some((s) => s.ob.tutorial && s.ob.z - run.pz > -0.6 && !(s.ob.kind === 'log' && s.done))) run.hint = null
  if (run.hint) return
  for (const s of run.obs) {
    const o = s.ob
    if (!o.tutorial || s.triggered) continue
    const dz = o.z - run.pz
    // shown about a second ahead, while the run keeps its pace
    if (dz <= 0.5 || dz >= run.level.speed * 1.1) continue
    s.triggered = true
    const need = o.kind === 'log' || o.kind === 'gap' || (o.kind === 'pile' && (o.lanes & laneBit(run.lane)) !== 0)
    if (!need) continue
    run.hint = o.kind === 'log' ? 'chop' : o.kind === 'gap' ? 'jump' : 'dodge'
    return
  }
}

function die(run: Run, why: Death): void {
  if (run.dead || run.won) return
  run.dead = why
  run.hint = null
  run.events.push('die')
}
